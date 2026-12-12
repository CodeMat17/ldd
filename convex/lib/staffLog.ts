import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { Doc, Id } from "../_generated/dataModel";
import { components } from "../_generated/api";
import { actorName } from "./auth";

/** Who made a staff change: an account, or the command line (users:createSystemAdmin and the like). */
export type StaffChangeBy = Doc<"users"> | "cli";

/** Record a change to a staff account. Call it before deleting the account, while its name and username can still be read. */
export async function logStaffChange(
  ctx: MutationCtx,
  kind: Doc<"staffChanges">["kind"],
  subject: Doc<"users">,
  by: StaffChangeBy,
  detail?: string,
) {
  const username = await ctx.runQuery(components.authUsername.public.getUsername, { userId: subject._id });
  await ctx.db.insert("staffChanges", {
    kind,
    subjectId: subject._id,
    subjectName: subject.name ?? "Unnamed",
    subjectUsername: username ?? undefined,
    actor: by === "cli" ? "Command line" : actorName(by),
    actorId: by === "cli" ? undefined : by._id,
    at: Date.now(),
    detail,
  });
}

export type ActorInfo = { username: string | null; deleted: boolean };

/**
 * The username behind each account ID on a page of records, and whether the account has since been
 * deleted. A deleted account's username comes from the staff log entry written when it was deleted.
 */
export async function actorInfo(
  ctx: QueryCtx,
  ids: Iterable<Id<"users"> | undefined>,
): Promise<Map<Id<"users">, ActorInfo>> {
  const out = new Map<Id<"users">, ActorInfo>();
  for (const id of new Set(ids)) {
    if (id === undefined) continue;
    const user = await ctx.db.get(id);
    if (user) {
      const username = await ctx.runQuery(components.authUsername.public.getUsername, { userId: id });
      out.set(id, { username, deleted: false });
    } else {
      const last = await ctx.db
        .query("staffChanges")
        .withIndex("by_subject", (q) => q.eq("subjectId", id))
        .order("desc")
        .first();
      out.set(id, { username: last?.subjectUsername ?? null, deleted: true });
    }
  }
  return out;
}

/** Adds `actorUsername` and `actorDeleted` to records that carry an `actorId`. */
export async function withActorInfo<T extends { actorId?: Id<"users"> }>(ctx: QueryCtx, rows: T[]) {
  const info = await actorInfo(
    ctx,
    rows.map((r) => r.actorId),
  );
  return rows.map((r) => {
    const i = r.actorId ? info.get(r.actorId) : undefined;
    return { ...r, actorUsername: i?.username ?? null, actorDeleted: i?.deleted ?? false };
  });
}
