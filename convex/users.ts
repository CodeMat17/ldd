import { ConvexError, v } from "convex/values";
import { internalMutation, mutation, query, type MutationCtx } from "./_generated/server";
import { components } from "./_generated/api";
import { getAuthUserId } from "@convex-dev/auth/server";
import type { Doc, Id } from "./_generated/dataModel";
import {
  VIEWER_ACCESS_ENDED,
  requireAccount,
  requireAdmin,
  requireSuperAdmin,
  requireSystemAdmin,
  viewerAccessEnded,
} from "./lib/auth";
import { isSuperAdmin, isSystemAdmin, isViewer } from "./lib/domain";
import { logStaffChange, type StaffChangeBy } from "./lib/staffLog";
import {
  MIN_PASSWORD_LENGTH,
  TEMP_PASSWORD_TTL_MS,
  VIEWER_ACCESS_TTL_MS,
  generateTempPassword,
  passwordErrorText,
} from "./lib/password";

/** Roles an account can be moved between. A viewer stays a viewer: make a new account instead. */
const role = v.union(v.literal("admin"), v.literal("staff"));
/** Roles a new account can be created with. */
const newRole = v.union(v.literal("admin"), v.literal("staff"), v.literal("viewer"));
const ROLE_ORDER = { admin: 0, staff: 1, viewer: 2 } as const;
const USERNAME_RE = /^[a-z0-9][a-z0-9._-]{2,31}$/;

// ── Convex Auth callbacks ────────────────────────────────────────────────

/**
 * Required by Convex Auth's sign-up flow. Self-registration is closed (the
 * sign-up function is not exported in auth.ts), so this always refuses as a
 * second guard.
 */
export const createUser = internalMutation({
  args: {
    method: v.object({
      name: v.literal("usernamePassword"),
      profile: v.object({}),
    }),
  },
  returns: v.id("users"),
  handler: async () => {
    throw new ConvexError("Registration is closed. Ask a super admin for an account.");
  },
});

/** Runs on every sign-in. Rejects deactivated accounts and lapsed temporary passwords. */
export const onSignIn = internalMutation({
  args: {
    method: v.object({
      name: v.literal("usernamePassword"),
      profile: v.object({}),
    }),
    userId: v.id("users"),
  },
  returns: v.null(),
  handler: async (ctx, { userId }) => {
    const user = await ctx.db.get(userId);
    if (!user) throw new ConvexError("This account no longer exists.");
    if (user.disabled) {
      throw new ConvexError("This account has been deactivated. Contact an administrator.");
    }
    if (viewerAccessEnded(user)) throw new ConvexError(VIEWER_ACCESS_ENDED);
    if (
      user.mustChangePassword &&
      user.tempPasswordExpiresAt !== undefined &&
      user.tempPasswordExpiresAt < Date.now()
    ) {
      throw new ConvexError(
        "Your temporary password has expired. Ask an administrator for a new one.",
      );
    }
    return null;
  },
});

// ── Current user ─────────────────────────────────────────────────────────

export const me = query({
  args: {},
  handler: async (ctx) => {
    const userId = (await getAuthUserId(ctx)) as Id<"users"> | null;
    if (userId === null) return null;
    const user = await ctx.db.get(userId);
    if (!user) return null;
    const username = await ctx.runQuery(components.authUsername.public.getUsername, { userId });
    return { ...user, username };
  },
});

export const setName = mutation({
  args: { name: v.string() },
  handler: async (ctx, { name }) => {
    const user = await requireAccount(ctx);
    const trimmed = name.trim();
    if (trimmed.length < 2) throw new ConvexError("Enter your full name.");
    await ctx.db.patch(user._id, { name: trimmed.slice(0, 80) });
  },
});

/**
 * Change your own password. Also how a temporary password is replaced:
 * clears the must-change flag once the new password is stored.
 */
export const setOwnPassword = mutation({
  args: { currentPassword: v.string(), newPassword: v.string() },
  handler: async (ctx, { currentPassword, newPassword }) => {
    const user = await requireAccount(ctx);
    if (newPassword === currentPassword) {
      return { ok: false as const, error: "Choose a password different from the current one." };
    }
    // Returned, not thrown, so the rate limiter's count is kept.
    const verified = await ctx.runMutation(components.authPassword.public.verifyPassword, {
      userId: user._id,
      password: currentPassword,
    });
    if (!verified.success) {
      const code = verified.userError.error === "RATE_LIMITED" ? "RATE_LIMITED" : "INVALID_CREDENTIALS";
      return { ok: false as const, error: passwordErrorText(code) };
    }
    const set = await ctx.runMutation(components.authPassword.public._internal_dangerous_setPassword, {
      userId: user._id,
      password: newPassword,
      minimumLength: MIN_PASSWORD_LENGTH,
    });
    if (!set.success) return { ok: false as const, error: passwordErrorText(set.userError.error) };
    await ctx.db.patch(user._id, { mustChangePassword: false, tempPasswordExpiresAt: undefined });
    return { ok: true as const };
  },
});

// ── Staff administration (administrators only) ──────────────────────────

export const listStaff = query({
  args: {},
  handler: async (ctx) => {
    const me = await requireAdmin(ctx);
    const users = await ctx.db.query("users").collect();
    const now = Date.now();
    const rows = await Promise.all(
      users.map(async (u) => ({
        _id: u._id,
        name: u.name ?? "Unnamed",
        username: await ctx.runQuery(components.authUsername.public.getUsername, { userId: u._id }),
        role: u.role,
        superAdmin: isSuperAdmin(u),
        systemAdmin: isSystemAdmin(u),
        disabled: u.disabled ?? false,
        createdAt: u.createdAt,
        isMe: u._id === me._id,
        passwordState: !u.mustChangePassword
          ? ("set" as const)
          : (u.tempPasswordExpiresAt ?? 0) < now
            ? ("expired" as const)
            : ("temporary" as const),
        tempPasswordExpiresAt: u.mustChangePassword ? u.tempPasswordExpiresAt : undefined,
        /** Viewers only: when their current access ends. */
        accessExpiresAt: isViewer(u) ? (u.accessExpiresAt ?? 0) : undefined,
        accessEnded: isViewer(u) && (u.accessExpiresAt ?? 0) < now,
      })),
    );
    return rows.sort(
      (a, b) =>
        Number(a.disabled) - Number(b.disabled) ||
        Number(b.systemAdmin) - Number(a.systemAdmin) ||
        Number(b.superAdmin) - Number(a.superAdmin) ||
        ROLE_ORDER[a.role] - ROLE_ORDER[b.role] ||
        a.name.localeCompare(b.name),
    );
  },
});

async function issueTempPassword(ctx: MutationCtx, userId: Id<"users">) {
  const tempPassword = generateTempPassword();
  const set = await ctx.runMutation(components.authPassword.public._internal_dangerous_setPassword, {
    userId,
    password: tempPassword,
    minimumLength: MIN_PASSWORD_LENGTH,
  });
  if (!set.success) throw new Error("Could not set the temporary password: " + set.userError.error);
  const user = await ctx.db.get(userId);
  if (isViewer(user)) {
    // A viewer keeps the password they are given: no change is asked for. Instead the whole
    // account works for 24 hours, and an administrator can grant more (extendAccess).
    const expiresAt = Date.now() + VIEWER_ACCESS_TTL_MS;
    await ctx.db.patch(userId, { mustChangePassword: false, tempPasswordExpiresAt: undefined, accessExpiresAt: expiresAt });
    return { tempPassword, expiresAt, viewer: true };
  }
  const expiresAt = Date.now() + TEMP_PASSWORD_TTL_MS;
  await ctx.db.patch(userId, { mustChangePassword: true, tempPasswordExpiresAt: expiresAt });
  return { tempPassword, expiresAt, viewer: false };
}

/** Insert an account with a username and a 24-hour temporary password. */
async function insertAccount(
  ctx: MutationCtx,
  args: { name: string; username: string },
  fields: Pick<Doc<"users">, "role" | "superAdmin" | "systemAdmin" | "createdBy">,
  by: StaffChangeBy,
) {
  const name = args.name.trim();
  const username = args.username.trim().toLowerCase();
  if (name.length < 2) throw new ConvexError("Enter the staff member's full name.");
  if (!USERNAME_RE.test(username)) {
    throw new ConvexError(
      "Usernames are 3–32 characters: lower-case letters, digits, dots, hyphens or underscores.",
    );
  }
  const taken = await ctx.runQuery(components.authUsername.public.getUserIdByUsername, { username });
  if (taken !== null) throw new ConvexError("That username is already in use.");

  const userId = await ctx.db.insert("users", {
    name: name.slice(0, 80),
    createdAt: Date.now(),
    ...fields,
  });
  const named = await ctx.runMutation(components.authUsername.public.setUsername, { userId, username });
  if (!named.success) {
    // Throwing rolls the whole mutation back, including the insert above.
    throw new ConvexError("That username cannot be used.");
  }
  const temp = await issueTempPassword(ctx, userId);
  const level = fields.systemAdmin
    ? "System admin"
    : fields.superAdmin
      ? "Super admin"
      : fields.role === "admin"
        ? "Administrator"
        : fields.role === "viewer"
          ? "Viewer (read-only)"
          : "Staff";
  await logStaffChange(ctx, "created", (await ctx.db.get(userId))!, by, `As ${level.toLowerCase()}`);
  return { userId, username, name, ...temp };
}

/**
 * Create an account with a password that works for 24 hours. Super admins and system administrators only.
 * Staff and administrators must replace the password at first sign-in. A viewer (read-only, e.g. the
 * Executive Director) keeps it, and the account itself stops working after 24 hours until access is extended.
 */
export const createStaff = mutation({
  args: { name: v.string(), username: v.string(), role: newRole },
  handler: async (ctx, args) => {
    const creator = await requireSuperAdmin(ctx);
    return await insertAccount(ctx, args, { role: args.role, createdBy: creator._id }, creator);
  },
});

/**
 * Create a super admin from the CLI or the Convex dashboard; the app cannot call it.
 * This is how the first account on a new deployment is made, now that sign-up is closed:
 *   npx convex run users:createSuperAdmin '{"name":"Full Name","username":"jdoe"}'
 * Returns a 24-hour temporary password, to be changed at first sign-in.
 */
export const createSuperAdmin = internalMutation({
  args: { name: v.string(), username: v.string() },
  handler: async (ctx, args) => {
    return await insertAccount(ctx, args, { role: "admin", superAdmin: true }, "cli");
  },
});

/**
 * Create a system administrator from the CLI or the Convex dashboard; the app cannot call it.
 * This is how the first account on a new deployment should be made:
 *   npx convex run users:createSystemAdmin '{"name":"Full Name","username":"jdoe"}'
 * Returns a 24-hour temporary password, to be changed at first sign-in.
 */
export const createSystemAdmin = internalMutation({
  args: { name: v.string(), username: v.string() },
  handler: async (ctx, args) => {
    return await insertAccount(ctx, args, { role: "admin", systemAdmin: true }, "cli");
  },
});

async function userIdByUsername(ctx: MutationCtx, username: string) {
  const userId = await ctx.runQuery(components.authUsername.public.getUserIdByUsername, {
    username: username.trim().toLowerCase(),
  });
  if (userId === null) throw new ConvexError("No account has that username.");
  return userId as Id<"users">;
}

/**
 * Make an existing account a system administrator. CLI only:
 *   npx convex run users:grantSystemAdmin '{"username":"..."}'
 */
export const grantSystemAdmin = internalMutation({
  args: { username: v.string() },
  handler: async (ctx, { username }) => {
    const userId = await userIdByUsername(ctx, username);
    await ctx.db.patch(userId, { role: "admin", systemAdmin: true, superAdmin: undefined, disabled: false, accessExpiresAt: undefined });
    await logStaffChange(ctx, "systemAdminGranted", (await ctx.db.get(userId))!, "cli");
  },
});

/**
 * Take system administrator away; the account stays a super admin. CLI only:
 *   npx convex run users:revokeSystemAdmin '{"username":"..."}'
 */
export const revokeSystemAdmin = internalMutation({
  args: { username: v.string() },
  handler: async (ctx, { username }) => {
    const userId = await userIdByUsername(ctx, username);
    const user = await ctx.db.get(userId);
    if (!isSystemAdmin(user)) throw new ConvexError("That account is not a system administrator.");
    await ctx.db.patch(userId, { systemAdmin: undefined, superAdmin: true });
    await logStaffChange(ctx, "systemAdminRemoved", user!, "cli", "Stays a super admin");
  },
});

async function otherUser(ctx: MutationCtx, admin: Doc<"users">, userId: Id<"users">) {
  if (userId === admin._id) throw new ConvexError("You cannot change your own account here.");
  const user = await ctx.db.get(userId);
  if (!user) throw new ConvexError("Account not found.");
  if (isSystemAdmin(user) && !isSystemAdmin(admin)) {
    throw new ConvexError("Only a system administrator can change a system administrator's account.");
  }
  if (isSuperAdmin(user) && !isSuperAdmin(admin)) {
    throw new ConvexError("Only a super admin can change a super admin's account.");
  }
  return user;
}

/** Replace a staff member's password with a new 24-hour temporary one. */
export const resetPassword = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const admin = await requireAdmin(ctx);
    const user = await otherUser(ctx, admin, userId);
    if (user.disabled) throw new ConvexError("Reactivate the account first.");
    const username = await ctx.runQuery(components.authUsername.public.getUsername, { userId });
    const temp = await issueTempPassword(ctx, userId);
    await logStaffChange(ctx, "passwordReset", user, admin);
    return { userId, username, name: user.name ?? "Unnamed", ...temp };
  },
});

/**
 * Give a read-only viewer another 24 hours from now, keeping their current password.
 * How the LDD Director (or any administrator) answers the Executive Director's request for more time.
 */
export const extendAccess = mutation({
  args: { userId: v.id("users") },
  handler: async (ctx, { userId }) => {
    const admin = await requireAdmin(ctx);
    const user = await otherUser(ctx, admin, userId);
    if (!isViewer(user)) throw new ConvexError("Only read-only accounts have timed access.");
    if (user.disabled) throw new ConvexError("Reactivate the account first.");
    const expiresAt = Date.now() + VIEWER_ACCESS_TTL_MS;
    await ctx.db.patch(userId, { accessExpiresAt: expiresAt });
    await logStaffChange(ctx, "accessExtended", user, admin, "24 hours");
    return { expiresAt };
  },
});

export const setRole = mutation({
  args: { userId: v.id("users"), role },
  handler: async (ctx, { userId, role }) => {
    const admin = await requireAdmin(ctx);
    const user = await otherUser(ctx, admin, userId);
    if (isSystemAdmin(user)) {
      throw new ConvexError("System administrators are managed from the CLI.");
    }
    if (isViewer(user)) {
      throw new ConvexError("A read-only account cannot change role. Create a staff account instead.");
    }
    if (role === "staff" && isSuperAdmin(user)) {
      throw new ConvexError("Remove super admin first, then change them to staff.");
    }
    if (user.role === role) return;
    await ctx.db.patch(userId, { role });
    await logStaffChange(ctx, "roleChanged", user, admin, role === "admin" ? "Staff → Administrator" : "Administrator → Staff");
  },
});

/** Make an administrator a super admin, or take it away. System administrators only. */
export const setSuperAdmin = mutation({
  args: { userId: v.id("users"), superAdmin: v.boolean() },
  handler: async (ctx, { userId, superAdmin }) => {
    const me = await requireSystemAdmin(ctx);
    const user = await otherUser(ctx, me, userId);
    if (isSystemAdmin(user)) {
      throw new ConvexError("System administrators are managed from the CLI.");
    }
    if (superAdmin && (user.role !== "admin" || user.disabled)) {
      throw new ConvexError("Only an active administrator can be made a super admin.");
    }
    if (isSuperAdmin(user) === superAdmin) return;
    await ctx.db.patch(userId, { superAdmin: superAdmin || undefined });
    await logStaffChange(ctx, superAdmin ? "superAdminGranted" : "superAdminRemoved", user, me);
  },
});

/**
 * Make an existing account a super admin. For deployments set up before super admins existed:
 * npx convex run users:grantSuperAdmin '{"username":"..."}'
 */
export const grantSuperAdmin = internalMutation({
  args: { username: v.string() },
  handler: async (ctx, { username }) => {
    const userId = await userIdByUsername(ctx, username);
    await ctx.db.patch(userId, { role: "admin", superAdmin: true, accessExpiresAt: undefined });
    await logStaffChange(ctx, "superAdminGranted", (await ctx.db.get(userId))!, "cli");
  },
});

/**
 * Issue a new 24-hour temporary password from the CLI, e.g. when the first
 * super admin's password is lost and nobody can sign in to reset it:
 *   npx convex run users:resetPasswordFromCli '{"username":"..."}' --prod
 */
export const resetPasswordFromCli = internalMutation({
  args: { username: v.string() },
  handler: async (ctx, { username }) => {
    const userId = await userIdByUsername(ctx, username);
    const temp = await issueTempPassword(ctx, userId);
    await logStaffChange(ctx, "passwordReset", (await ctx.db.get(userId))!, "cli");
    return temp;
  },
});

/** Deactivated accounts are blocked at sign-in and in every function. */
export const setDisabled = mutation({
  args: { userId: v.id("users"), disabled: v.boolean() },
  handler: async (ctx, { userId, disabled }) => {
    const admin = await requireAdmin(ctx);
    const user = await otherUser(ctx, admin, userId);
    if ((user.disabled ?? false) === disabled) return;
    await ctx.db.patch(userId, { disabled });
    await logStaffChange(ctx, disabled ? "deactivated" : "reactivated", user, admin);
  },
});

/**
 * Delete a staff account for good. System administrators only, and only once the account has been
 * deactivated; the username must be typed again to confirm. System administrators cannot be deleted:
 * revoke system admin from the CLI first.
 *
 * What the person did stays on record: licence activity, renewals and screen changes keep the name
 * copied in at the time and the account ID, and the staff log keeps their name and username.
 * The username is freed, so it can be given to someone else.
 */
export const deleteStaff = mutation({
  args: { userId: v.id("users"), confirmUsername: v.string() },
  handler: async (ctx, { userId, confirmUsername }) => {
    const me = await requireSystemAdmin(ctx);
    const user = await otherUser(ctx, me, userId);
    if (isSystemAdmin(user)) {
      throw new ConvexError("A system administrator cannot be deleted. Revoke system admin from the CLI first.");
    }
    if (!user.disabled) throw new ConvexError("Deactivate the account before deleting it.");
    const username = await ctx.runQuery(components.authUsername.public.getUsername, { userId });
    if (username !== null && confirmUsername.trim().toLowerCase() !== username.toLowerCase()) {
      throw new ConvexError("The username you typed does not match this account.");
    }

    // Logged first, while the name and username can still be read.
    await logStaffChange(ctx, "deleted", user, me);

    // Sign the account out everywhere.
    const sessions = await ctx.runQuery(components.auth.public.listSessions, { userId });
    if (sessions.length > 0) {
      await ctx.runMutation(components.auth.public.revokeSessions, {
        sessionIds: sessions.map((s) => s.sessionId),
      });
    }
    // The password component cannot delete a stored password, so replace it with one nobody knows.
    // Without a username the account cannot be signed in to anyway; this is a second guard.
    const set = await ctx.runMutation(components.authPassword.public._internal_dangerous_setPassword, {
      userId,
      password: [generateTempPassword(), generateTempPassword(), generateTempPassword()].join("-"),
      minimumLength: MIN_PASSWORD_LENGTH,
    });
    if (!set.success) throw new Error("Could not clear the password: " + set.userError.error);
    // Frees the username for reuse.
    await ctx.runMutation(components.authUsername.public.deleteUsername, { userId });

    // Records that point at this account (actorId, createdBy) keep the ID on purpose: the staff
    // log entry above ties it to the name and username.
    await ctx.db.delete(userId);
    return { name: user.name ?? "Unnamed", username };
  },
});

/** Changes to staff accounts, newest first. Super admins only, like the licence audit trail. */
export const listStaffChanges = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit }) => {
    await requireSuperAdmin(ctx);
    return await ctx.db
      .query("staffChanges")
      .withIndex("by_at")
      .order("desc")
      .take(Math.min(limit ?? 50, 200));
  },
});
