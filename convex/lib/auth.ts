import { getAuthUserId } from "@convex-dev/auth/server";
import { ConvexError } from "convex/values";
import type { QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { isSuperAdmin, isSystemAdmin, isViewer } from "./domain";

export const VIEWER_ACCESS_ENDED = "Your 24-hour access has ended. Ask the LDD Director for more time.";

/** A viewer whose access window has passed. Checked at sign-in and in every function. */
export function viewerAccessEnded(user: Doc<"users">, now = Date.now()) {
  return isViewer(user) && (user.accessExpiresAt ?? 0) < now;
}

/** The signed-in, active user, whatever the state of their password. */
export async function requireAccount(ctx: QueryCtx): Promise<Doc<"users">> {
  const userId = (await getAuthUserId(ctx)) as Id<"users"> | null;
  if (userId === null) throw new ConvexError("You need to sign in.");
  const user = await ctx.db.get(userId);
  if (user === null) throw new ConvexError("Your account no longer exists.");
  if (user.disabled) throw new ConvexError("This account has been deactivated.");
  if (viewerAccessEnded(user)) throw new ConvexError(VIEWER_ACCESS_ENDED);
  return user;
}

/** An active user who has replaced any temporary password. */
export async function requireUser(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await requireAccount(ctx);
  if (user.mustChangePassword) {
    throw new ConvexError("Set a new password before continuing.");
  }
  return user;
}

/** Anyone who may change records: staff and administrators, never a read-only viewer. */
export async function requireEditor(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (isViewer(user)) throw new ConvexError("This account is read-only.");
  return user;
}

export async function requireAdmin(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") {
    throw new ConvexError("Only an administrator can do this.");
  }
  return user;
}

export async function requireSuperAdmin(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (!isSuperAdmin(user)) {
    throw new ConvexError("Only a super admin can do this.");
  }
  return user;
}

export async function requireSystemAdmin(ctx: QueryCtx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (!isSystemAdmin(user)) {
    throw new ConvexError("Only a system administrator can do this.");
  }
  return user;
}

export function actorName(user: Doc<"users">) {
  return user.name ?? "Staff member";
}

/** Who acted, as stored on records: the name at the time, and the account, which outlives a later rename or deletion. */
export type Actor = { actor: string; actorId?: Id<"users"> };

export function actorOf(user: Doc<"users">): Actor {
  return { actor: actorName(user), actorId: user._id };
}
