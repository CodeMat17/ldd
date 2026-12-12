// One-off import of the licence register from the old spreadsheet (DATABASE UPDATE-1.xlsx).
// The rows are cleaned outside Convex and sent here in batches with `npx convex run importData:run`.
// Each row carries its source ("SHEET, row N"), so running a batch twice does not duplicate it.
import { v } from "convex/values";
import { internalMutation } from "./_generated/server";
import { category, licenceStatus, licenceType, zone } from "./schema";
import { zoneOfState } from "./lib/domain";

const ACTOR = "Database import";
const SOURCE_PREFIX = "Imported from the old database: ";

const row = v.object({
  holder: v.string(),
  category,
  licenceType: v.optional(licenceType),
  state: v.string(),
  zone,
  address: v.string(),
  contactPerson: v.optional(v.string()),
  phone: v.optional(v.string()),
  email: v.optional(v.string()),
  originalScreens: v.optional(v.number()),
  originalScreenDetails: v.optional(v.string()),
  originalSeats: v.optional(v.number()),
  remarks: v.optional(v.string()),
  status: licenceStatus,
  issuedAt: v.number(),
  expiresAt: v.number(),
  kind: v.union(v.literal("issued"), v.literal("renewed"), v.literal("submitted")),
  /** Where the row came from, e.g. "NATIONAL DISTRIBUTORS, row 5". */
  source: v.string(),
  /** A later state of the screens (the sheet's NEW columns), when it differs from the declaration. */
  change: v.optional(
    v.object({
      screens: v.number(),
      screenDetails: v.optional(v.string()),
      reason: v.string(),
      effectiveAt: v.number(),
    }),
  ),
});

export const run = internalMutation({
  args: { rows: v.array(row) },
  handler: async (ctx, { rows }) => {
    const done = new Set<string>();
    for (const a of await ctx.db.query("activity").collect()) {
      if (a.actor === ACTOR && a.fields?.[0]?.startsWith(SOURCE_PREFIX)) done.add(a.fields[0]);
    }
    let added = 0;
    for (const { kind, source, change, ...r } of rows) {
      const tag = SOURCE_PREFIX + source;
      if (done.has(tag)) continue;
      if (zoneOfState(r.state) !== r.zone) throw new Error(`${source}: ${r.state} is not in ${r.zone}.`);
      const id = await ctx.db.insert("licences", {
        ...r,
        ...(change
          ? { currentScreens: change.screens, currentScreenDetails: change.screenDetails }
          : {}),
        updatedAt: Date.now(),
      });
      const base = { licenceId: id, holder: r.holder, zone: r.zone, actor: ACTOR };
      await ctx.db.insert("activity", { ...base, kind, at: r.issuedAt, fields: [tag] });
      if (change) {
        await ctx.db.insert("screenChanges", { licenceId: id, ...change, actor: ACTOR, at: Date.now() });
        await ctx.db.insert("activity", {
          ...base,
          kind: "screensChanged",
          at: change.effectiveAt,
          fields: [`${r.originalScreens} → ${change.screens} screens (from the old database)`],
        });
      }
      added++;
    }
    return `Imported ${added} of ${rows.length} rows.`;
  },
});

/**
 * Removes the demo licences made by seed.ts, with their screen changes and activity.
 * Licences entered by people are kept.
 */
export const clearDemo = internalMutation({
  args: {},
  handler: async (ctx) => {
    const demo = new Set<string>();
    for (const a of await ctx.db.query("activity").collect()) {
      if (a.actor === "Demo import" && (a.kind === "submitted" || a.kind === "renewed" || a.kind === "approved")) {
        demo.add(a.licenceId);
      }
    }
    let licences = 0;
    for (const l of await ctx.db.query("licences").collect()) {
      if (!demo.has(l._id)) continue;
      for (const c of await ctx.db.query("screenChanges").withIndex("by_licence", (q) => q.eq("licenceId", l._id)).collect()) {
        await ctx.db.delete(c._id);
      }
      for (const a of await ctx.db.query("activity").withIndex("by_licence", (q) => q.eq("licenceId", l._id)).collect()) {
        await ctx.db.delete(a._id);
      }
      await ctx.db.delete(l._id);
      licences++;
    }
    return `Removed ${licences} demo licences.`;
  },
});

/**
 * Post-import corrections: deletes test licences (with their history) and sets corrected emails,
 * dropping the "not valid" remark the import left for them.
 */
export const correct = internalMutation({
  args: {
    remove: v.array(v.id("licences")),
    emails: v.array(v.object({ id: v.id("licences"), email: v.string() })),
  },
  handler: async (ctx, { remove, emails }) => {
    for (const id of remove) {
      for (const c of await ctx.db.query("screenChanges").withIndex("by_licence", (q) => q.eq("licenceId", id)).collect()) {
        await ctx.db.delete(c._id);
      }
      for (const a of await ctx.db.query("activity").withIndex("by_licence", (q) => q.eq("licenceId", id)).collect()) {
        await ctx.db.delete(a._id);
      }
      await ctx.db.delete(id);
    }
    for (const { id, email } of emails) {
      const l = await ctx.db.get(id);
      if (!l) throw new Error(`Licence ${id} not found.`);
      const remarks =
        l.remarks
          ?.split("\n")
          .filter((line) => !line.startsWith("Email as written in the old database (not valid):"))
          .join("\n") || undefined;
      await ctx.db.patch(id, { email, remarks, updatedAt: Date.now() });
      await ctx.db.insert("activity", {
        kind: "updated",
        licenceId: id,
        holder: l.holder,
        licenceNo: l.licenceNo,
        zone: l.zone,
        actor: ACTOR,
        at: Date.now(),
        fields: ["Email (corrected from the old database)"],
      });
    }
    return `Removed ${remove.length} licences, corrected ${emails.length} emails.`;
  },
});
