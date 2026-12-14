import { ConvexError, v } from "convex/values";
import { paginationOptsValidator } from "convex/server";
import { stream } from "convex-helpers/server/stream";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import schema, { category, licenceType, zone } from "./schema";
import { actorName, actorOf, requireAdmin, requireEditor, requireSuperAdmin, requireUser, type Actor } from "./lib/auth";
import { withActorInfo } from "./lib/staffLog";
import {
  DAY_MS,
  DECLARED_SCREENS,
  LICENCE_TERM_MS,
  PARTICULAR_LABEL,
  REGISTRATION_LABEL,
  SCREEN_PARTICULARS,
  bandOf,
  checkLicenceType,
  daysLeft,
  hasScreens,
  isSuperAdmin,
  licencePrefix,
  licenceYearError,
  screenChangeKind,
  serialError,
  zoneOfState,
  type Band,
  type Category,
  type ParticularKey,
  type RegistrationKey,
} from "./lib/domain";

/** Most search results returned. Search is by relevance, so it comes back as one page. */
const SEARCH_LIMIT = 400;
/** Most licences one page of the register may scan, so a sparse filter never reads the whole table at once. */
const PAGE_MAX_ROWS_READ = 2000;

/** The particulars of a business. Everything but the address is optional and can be filled in later. */
const particulars = {
  address: v.string(),
  contactPerson: v.optional(v.string()),
  contactRole: v.optional(v.string()),
  phone: v.optional(v.string()),
  email: v.optional(v.string()),
  chain: v.optional(v.string()),
  originalScreens: v.optional(v.number()),
  originalScreenDetails: v.optional(v.string()),
  originalSeats: v.optional(v.number()),
  remarks: v.optional(v.string()),
};
type Particulars = {
  address: string;
  contactPerson?: string;
  contactRole?: string;
  phone?: string;
  email?: string;
  chain?: string;
  originalScreens?: number;
  originalScreenDetails?: string;
  originalSeats?: number;
  remarks?: string;
};

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const text = (s: string | undefined) => s?.trim() || undefined;

function count(n: number | undefined, label: string) {
  if (n === undefined) return undefined;
  if (!Number.isInteger(n) || n < 0) throw new ConvexError(`${label} must be a whole number, 0 or more.`);
  return n;
}

/** Trims text, turns blanks into undefined, checks values, and drops screen fields for categories without screens. */
function cleanParticulars(p: Particulars, cat: Category): Particulars {
  const address = p.address.trim();
  if (address.length < 5) throw new ConvexError("Enter the address.");
  const email = text(p.email)?.toLowerCase();
  if (email && !EMAIL_RE.test(email)) throw new ConvexError("Enter a valid email address.");
  const out: Particulars = {
    address,
    contactPerson: text(p.contactPerson),
    contactRole: text(p.contactRole),
    phone: text(p.phone),
    email,
    chain: text(p.chain),
    originalScreens: count(p.originalScreens, PARTICULAR_LABEL.originalScreens),
    originalScreenDetails: text(p.originalScreenDetails),
    originalSeats: count(p.originalSeats, PARTICULAR_LABEL.originalSeats),
    remarks: text(p.remarks),
  };
  if (!hasScreens(cat)) for (const k of SCREEN_PARTICULARS) delete out[k];
  return out;
}

function withBand(l: Doc<"licences">, now: number) {
  return {
    ...l,
    band: bandOf(l, now),
    daysLeft: daysLeft(l.expiresAt, now),
  };
}
export type LicenceRow = ReturnType<typeof withBand>;

const listArgs = {
  search: v.optional(v.string()),
  zone: v.optional(zone),
  category: v.optional(category),
  bands: v.optional(
    v.array(
      v.union(
        v.literal("valid"),
        v.literal("due90"),
        v.literal("due60"),
        v.literal("due30"),
        v.literal("expired"),
        v.literal("pending"),
      ),
    ),
  ),
  /**
   * Include revoked licences. On its own it lists only revoked licences;
   * with `bands` it lists those bands and the revoked ones.
   */
  revoked: v.optional(v.boolean()),
};
type ListArgs = {
  search?: string;
  zone?: Doc<"licences">["zone"];
  category?: Category;
  bands?: Band[];
  revoked?: boolean;
};

/** Builds the test for the register filters other than search: zone, category, bands and revoked. */
function matcher(args: ListArgs, now: number) {
  const bandSet = args.bands?.length ? new Set<Band>(args.bands) : null;
  return (d: Doc<"licences">) => {
    if (args.zone && d.zone !== args.zone) return false;
    if (args.category && d.category !== args.category) return false;
    if (d.status === "revoked") return !!args.revoked;
    if (bandSet) {
      const band = bandOf(d, now);
      return band !== null && bandSet.has(band);
    }
    return !args.revoked; // "Revoked" alone shows only revoked licences.
  };
}

/** Licences matching a search term: an exact licence number, otherwise full-text on the holder, by relevance. */
async function searchDocs(ctx: QueryCtx, term: string, args: ListArgs, limit: number) {
  const byNo = await ctx.db
    .query("licences")
    .withIndex("by_licenceNo", (q) => q.eq("licenceNo", term.toUpperCase()))
    .first();
  if (byNo) return [byNo];
  return await ctx.db
    .query("licences")
    .withSearchIndex("search_holder", (q) => {
      const s = q.search("holder", term);
      return args.zone ? s.eq("zone", args.zone) : s;
    })
    .take(Math.min(limit, 1000));
}

/** A stream of licences soonest expiry first, narrowed by zone and category through an index where they are set. */
function byExpiry(ctx: QueryCtx, args: ListArgs) {
  const q = stream(ctx.db, schema).query("licences");
  const { zone, category } = args;
  if (zone && category) {
    return q
      .withIndex("by_zone_category_expiresAt", (r) => r.eq("zone", zone).eq("category", category))
      .order("asc");
  }
  if (zone) return q.withIndex("by_zone_expiresAt", (r) => r.eq("zone", zone)).order("asc");
  if (category) return q.withIndex("by_category_expiresAt", (r) => r.eq("category", category)).order("asc");
  return q.withIndex("by_expiresAt").order("asc");
}

/** The licences matching the register filters, soonest expiry first (search results by relevance). */
async function filteredRows(ctx: QueryCtx, args: ListArgs, limit: number) {
  const now = Date.now();
  const term = args.search?.trim();
  const docs = term
    ? await searchDocs(ctx, term, args, limit)
    : await byExpiry(ctx, args).collect();
  const keep = matcher(args, now);
  const rows = [];
  for (const d of docs) {
    if (!keep(d)) continue;
    rows.push(withBand(d, now));
    if (rows.length >= limit) break;
  }
  return { rows, truncated: rows.length >= limit };
}

/**
 * One page of the register, soonest expiry first. Read it with `usePaginatedQuery` from
 * convex-helpers/react. A search comes back as a single, final page, by relevance.
 */
export const list = query({
  args: { ...listArgs, paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts, ...args }) => {
    await requireUser(ctx);
    const now = Date.now();
    const keep = matcher(args, now);

    const term = args.search?.trim();
    if (term) {
      const docs = await searchDocs(ctx, term, args, SEARCH_LIMIT);
      return {
        page: docs.filter(keep).map((d) => withBand(d, now)),
        isDone: true,
        continueCursor: "",
      };
    }

    const result = await byExpiry(ctx, args)
      .filterWith(async (d) => keep(d))
      .paginate({ ...paginationOpts, maximumRowsRead: PAGE_MAX_ROWS_READ });
    return { ...result, page: result.page.map((d) => withBand(d, now)) };
  },
});

/** Every licence matching the register filters, for download as Excel or CSV. Administrators only (it includes contact details). */
export const exportRows = query({
  args: listArgs,
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const { rows } = await filteredRows(ctx, args, 10_000);
    return rows.map((r) => ({
      ...r,
      // The screens in force now: the latest change, or the declaration if there has been none.
      screensNow: r.currentScreens ?? r.originalScreens,
      seatsNow: r.currentScreens !== undefined ? r.currentSeats : r.originalSeats,
    }));
  },
});

export const get = query({
  args: { id: v.id("licences") },
  handler: async (ctx, { id }) => {
    const user = await requireUser(ctx);
    const doc = await ctx.db.get(id);
    if (!doc) return null;
    // The audit trail is for super admins only.
    const history = isSuperAdmin(user)
      ? await withActorInfo(
          ctx,
          await ctx.db
            .query("activity")
            .withIndex("by_licence", (q) => q.eq("licenceId", id))
            .order("desc")
            .take(20),
        )
      : null;
    const initial = initialOf(doc);
    // Newest first for display.
    const screenChanges = initial ? withBefore(initial, await changesOf(ctx, id)).reverse() : [];
    // Renewals and their payment references are for administrators. Newest first.
    const renewals =
      user.role === "admin"
        ? (
            await ctx.db
              .query("renewals")
              .withIndex("by_licence", (q) => q.eq("licenceId", id))
              .order("desc")
              .take(10)
          ).map((r, i) => ({ ...r, canUndo: i === 0 && canUndoRenewal(doc, r) }))
        : null;
    return { licence: withBand(doc, Date.now()), history, screenChanges, renewals };
  },
});

/**
 * Builds the licence number: NFVCB and the code come from the category and type, the year and
 * serial are entered by staff. Checks that it is valid and not already taken (except by `self`).
 * A blank serial means the number is not known yet: the licence is recorded without one.
 */
async function licenceNoFor(
  ctx: MutationCtx,
  cat: Doc<"licences">["category"],
  type: Doc<"licences">["licenceType"],
  year: number,
  rawSerial: string | undefined,
  self?: Id<"licences">,
) {
  if (!rawSerial?.trim()) return undefined;
  const yearError = licenceYearError(year);
  if (yearError) throw new ConvexError(yearError);
  const error = serialError(rawSerial);
  if (error) throw new ConvexError(error);
  const licenceNo = licencePrefix(cat, type, year) + rawSerial.trim();
  await assertLicenceNoFree(ctx, licenceNo, self);
  return licenceNo;
}

async function log(
  ctx: MutationCtx,
  kind: Doc<"activity">["kind"],
  l: Doc<"licences">,
  by: Actor,
  fields?: string[],
) {
  return await ctx.db.insert("activity", {
    kind,
    licenceId: l._id,
    holder: l.holder,
    licenceNo: l.licenceNo,
    zone: l.zone,
    ...by,
    at: Date.now(),
    fields,
  });
}

/** Submit a new licence application. It waits as "pending" until approved. */
export const submit = mutation({
  args: {
    holder: v.string(),
    category,
    licenceType: v.optional(licenceType),
    state: v.string(),
    /** The six-digit last part of the licence number, entered by staff. Blank when not known yet. */
    serial: v.optional(v.string()),
    /** The year in the licence number. Defaults to this year; earlier for a back-dated licence. */
    year: v.optional(v.number()),
    ...particulars,
  },
  handler: async (ctx, { serial, year, ...args }) => {
    const user = await requireEditor(ctx);
    const holder = args.holder.trim();
    if (holder.length < 3) throw new ConvexError("Enter the licence holder's name.");
    const details = cleanParticulars(args, args.category);
    const typeError = checkLicenceType(args.category, args.licenceType);
    if (typeError) throw new ConvexError(typeError);
    const z = zoneOfState(args.state);
    if (!z) throw new ConvexError("Choose a valid state.");

    const licenceNo = await licenceNoFor(
      ctx,
      args.category,
      args.licenceType,
      year ?? new Date().getFullYear(),
      serial,
    );

    const now = Date.now();
    const id = await ctx.db.insert("licences", {
      licenceNo,
      holder,
      category: args.category,
      licenceType: args.licenceType,
      zone: z,
      state: args.state,
      ...details,
      issuedAt: now,
      expiresAt: now,
      status: "pending",
      updatedAt: now,
    });
    await log(ctx, "submitted", (await ctx.db.get(id))!, actorOf(user));
    return id;
  },
});

/** Approve a pending application. The licence runs for a year from `startsAt`. */
export const approve = mutation({
  args: { id: v.id("licences"), startsAt: v.optional(v.number()) },
  handler: async (ctx, { id, startsAt }) => {
    const user = await requireAdmin(ctx);
    const l = await ctx.db.get(id);
    if (!l) throw new ConvexError("Licence not found.");
    if (l.status !== "pending") throw new ConvexError("This licence is not awaiting approval.");
    const start = startsAt ?? Date.now();
    await ctx.db.patch(id, {
      status: "active",
      issuedAt: start,
      expiresAt: start + LICENCE_TERM_MS,
      updatedAt: Date.now(),
    });
    await log(ctx, "approved", l, actorOf(user));
  },
});

/**
 * Mark a licence renewed once the renewal fee has been paid. Administrators only.
 * A licence still in force runs on for a year from its current expiry date.
 * An expired licence is renewed directly, for a year from `startsAt` (default today, never
 * before the day it expired).
 */
export const renew = mutation({
  args: {
    id: v.id("licences"),
    /** Receipt or payment reference, kept in the audit trail. */
    paymentRef: v.optional(v.string()),
    startsAt: v.optional(v.number()),
  },
  handler: async (ctx, { id, paymentRef, startsAt }) => {
    const user = await requireAdmin(ctx);
    const l = await ctx.db.get(id);
    if (!l) throw new ConvexError("Licence not found.");
    if (l.status !== "active") {
      throw new ConvexError(
        l.status === "revoked"
          ? "A revoked licence cannot be renewed. Undo the revocation first."
          : "A pending licence must be approved, not renewed.",
      );
    }
    const now = Date.now();
    const expired = l.expiresAt < now;
    let start = l.expiresAt;
    if (expired) {
      if (startsAt !== undefined && startsAt > now + DAY_MS) {
        throw new ConvexError("The renewal cannot start in the future.");
      }
      // A date before the expiry (or earlier on the day it expired) starts the renewal at the expiry.
      start = Math.max(startsAt ?? now, l.expiresAt);
    }
    const expiresAt = start + LICENCE_TERM_MS;
    await ctx.db.patch(id, { expiresAt, updatedAt: now });
    const ref = text(paymentRef);
    if (ref && ref.length > 100) throw new ConvexError("The payment reference is too long.");
    const activityId = await log(ctx, "renewed", l, actorOf(user), [
      `${fmtDate(start)} → ${fmtDate(expiresAt)}`,
      ...(ref ? [`Payment ref: ${ref}`] : []),
    ]);
    await ctx.db.insert("renewals", {
      licenceId: id,
      previousExpiresAt: l.expiresAt,
      startsAt: start,
      expiresAt,
      paymentRef: ref,
      ...actorOf(user),
      at: now,
      activityId,
    });
    return expiresAt;
  },
});

/** A renewal can be undone only while it is the licence's latest and its expiry date is still the one it set. */
function canUndoRenewal(l: Doc<"licences">, r: Doc<"renewals">) {
  return l.status === "active" && l.expiresAt === r.expiresAt;
}

/** Undo the latest renewal (e.g. marked on the wrong licence): the previous expiry date comes back. Administrators only. */
export const undoRenewal = mutation({
  args: { renewalId: v.id("renewals") },
  handler: async (ctx, { renewalId }) => {
    const user = await requireAdmin(ctx);
    const r = await ctx.db.get(renewalId);
    if (!r) throw new ConvexError("This renewal has already been undone.");
    const l = await ctx.db.get(r.licenceId);
    if (!l) throw new ConvexError("Licence not found.");
    const latest = await ctx.db
      .query("renewals")
      .withIndex("by_licence", (q) => q.eq("licenceId", l._id))
      .order("desc")
      .first();
    if (latest?._id !== r._id) throw new ConvexError("Only the latest renewal can be undone.");
    if (!canUndoRenewal(l, r)) {
      throw new ConvexError(
        l.status === "active"
          ? "The expiry date has changed since this renewal, so it cannot be undone."
          : "Only an active licence's renewal can be undone.",
      );
    }
    const now = Date.now();
    await ctx.db.patch(l._id, { expiresAt: r.previousExpiresAt, updatedAt: now });
    await ctx.db.delete(r._id);
    if (await ctx.db.get(r.activityId)) await ctx.db.patch(r.activityId, { undoneAt: now });
    await log(ctx, "renewalUndone", l, actorOf(user), [
      `Renewal of ${fmtDate(r.at)} by ${r.actor} undone; expiry back to ${fmtDate(r.previousExpiresAt)}`,
      ...(r.paymentRef ? [`Payment ref was: ${r.paymentRef}`] : []),
    ]);
    return r.previousExpiresAt;
  },
});

/** Throws unless `licenceNo` is free, apart from the licence `self` that may already hold it. */
async function assertLicenceNoFree(ctx: MutationCtx, licenceNo: string, self?: Id<"licences">) {
  const taken = await ctx.db
    .query("licences")
    .withIndex("by_licenceNo", (q) => q.eq("licenceNo", licenceNo))
    .first();
  if (taken && taken._id !== self) throw new ConvexError(`${licenceNo} is already issued to ${taken.holder}.`);
}

/**
 * Update a licence's registration and particulars. Send every field: a blank or missing particular is cleared.
 * `number` is optional: leave it out to keep the number. Only its year and serial are sent; NFVCB and the
 * code are set from the category and type. Any staff member can fill in a missing number;
 * only a super admin can change one that is recorded, and it can be corrected but not removed.
 * Any staff member can correct the holder and state. Only an administrator can change the category or
 * licence type; the licence number keeps the code it was issued with.
 * The screen declaration can be filled in by any staff member while it is empty; once recorded,
 * only an administrator can correct it. Real changes of screens go through recordScreenChange.
 */
export const update = mutation({
  args: {
    id: v.id("licences"),
    holder: v.string(),
    category,
    licenceType: v.optional(licenceType),
    state: v.string(),
    number: v.optional(v.object({ year: v.number(), serial: v.string() })),
    ...particulars,
  },
  handler: async (
    ctx,
    { id, holder: rawHolder, category: cat, licenceType: type, state, number, ...input },
  ) => {
    const user = await requireEditor(ctx);
    const l = await ctx.db.get(id);
    if (!l) throw new ConvexError("Licence not found.");

    // A blank serial keeps the number as it is (or leaves the licence without one).
    const entered = number && (await licenceNoFor(ctx, cat, type, number.year, number.serial, id));
    const licenceNo = entered ?? l.licenceNo;
    const noChanged = licenceNo !== l.licenceNo;
    if (noChanged && l.licenceNo !== undefined && !isSuperAdmin(user)) {
      throw new ConvexError("Only a super admin can change the licence number.");
    }

    const holder = rawHolder.trim();
    if (holder.length < 3) throw new ConvexError("Enter the licence holder's name.");
    const z = zoneOfState(state);
    if (!z) throw new ConvexError("Choose a valid state.");
    const reg = { holder, category: cat, licenceType: type, state };
    const regChanged = (Object.keys(REGISTRATION_LABEL) as RegistrationKey[]).filter((k) => l[k] !== reg[k]);
    if (regChanged.includes("category") || regChanged.includes("licenceType")) {
      if (user.role !== "admin") throw new ConvexError("Only an administrator can change the category or licence type.");
      const typeError = checkLicenceType(cat, type);
      if (typeError) throw new ConvexError(typeError);
      if (!hasScreens(cat) && DECLARED_SCREENS.some((k) => l[k] !== undefined)) {
        throw new ConvexError(`Screens are on record for ${l.holder}, so it cannot become a ${cat.toLowerCase()} licence.`);
      }
    }

    const next = cleanParticulars(input, cat);
    const changed = (Object.keys(PARTICULAR_LABEL) as ParticularKey[]).filter((k) => l[k] !== next[k]);
    if (changed.length === 0 && regChanged.length === 0 && !noChanged) return;
    const declared = DECLARED_SCREENS.some((k) => l[k] !== undefined);
    if (user.role !== "admin" && declared && changed.some((k) => DECLARED_SCREENS.includes(k))) {
      throw new ConvexError("The screen declaration is already recorded. Only an administrator can correct it.");
    }
    // Initial screen data can be corrected but never removed once recorded.
    const cleared = DECLARED_SCREENS.find((k) => l[k] !== undefined && next[k] === undefined);
    if (cleared) {
      throw new ConvexError(`${PARTICULAR_LABEL[cleared]} is recorded and cannot be removed, only corrected.`);
    }

    // The declaration is where the first change starts from: no change may be left changing nothing.
    if (changed.some((k) => DECLARED_SCREENS.includes(k)) && next.originalScreens !== undefined) {
      const newInitial = { screens: next.originalScreens, details: next.originalScreenDetails, seats: next.originalSeats };
      checkChain(newInitial, await changesOf(ctx, id), "This correction");
    }

    const patch: Partial<Doc<"licences">> = {};
    for (const k of changed) (patch as Record<string, unknown>)[k] = next[k];
    for (const k of regChanged) (patch as Record<string, unknown>)[k] = reg[k];
    if (regChanged.includes("state")) patch.zone = z;
    if (noChanged) patch.licenceNo = licenceNo;
    await ctx.db.patch(id, { ...patch, updatedAt: Date.now() });
    // Registration changes, and corrections to the declaration, keep the old value in the audit trail.
    const fields = [
      ...(noChanged ? [`Licence number: ${show(l.licenceNo)} → ${licenceNo}`] : []),
      ...regChanged.map((k) => `${REGISTRATION_LABEL[k]}: ${show(l[k])} → ${show(reg[k])}`),
      ...changed.map((k) =>
        DECLARED_SCREENS.includes(k) && l[k] !== undefined
          ? `${PARTICULAR_LABEL[k]}: ${show(l[k])} → ${show(next[k])}`
          : PARTICULAR_LABEL[k],
      ),
    ];
    await log(ctx, "updated", { ...l, ...patch }, actorOf(user), fields);
  },
});

// ---- Changes of screens ----------------------------------------------------
//
// A change stores only the state the business moved TO. The state before it, and so
// whether it was an upgrade or a downgrade, is worked out from the change before it
// (or from the declaration, for the first). Editing or deleting any change, or
// correcting the declaration, therefore keeps the whole history consistent.
// Changes are ordered by effective date; equal dates keep the order they were recorded in.

type ScreenState = { screens: number; details?: string; seats?: number };
type ChangeValues = { screens: number; screenDetails?: string; seats?: number; reason?: string; effectiveAt: number };

const screenChangeArgs = {
  screens: v.number(),
  screenDetails: v.optional(v.string()),
  seats: v.optional(v.number()),
  reason: v.optional(v.string()),
  effectiveAt: v.number(),
};

function fmtDate(t: number) {
  return new Date(t).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "Africa/Lagos",
  });
}

/** A value for the audit trail; long text is shortened. */
function show(x: string | number | undefined) {
  if (x === undefined) return "(blank)";
  const s = String(x);
  return s.length > 80 ? `${s.slice(0, 77)}…` : s;
}

function initialOf(l: Doc<"licences">): ScreenState | null {
  return l.originalScreens === undefined
    ? null
    : { screens: l.originalScreens, details: l.originalScreenDetails, seats: l.originalSeats };
}

const stateOf = (c: ChangeValues): ScreenState => ({ screens: c.screens, details: c.screenDetails, seats: c.seats });
const sameState = (a: ScreenState, b: ScreenState) =>
  a.screens === b.screens && a.details === b.details && a.seats === b.seats;

/** All changes of screens for a licence, oldest first. */
function changesOf(ctx: QueryCtx, licenceId: Id<"licences">) {
  return ctx.db
    .query("screenChanges")
    .withIndex("by_licence", (q) => q.eq("licenceId", licenceId))
    .order("asc")
    .collect();
}

/** Each change with the state before it and its kind. */
function withBefore<T extends ChangeValues>(initial: ScreenState, changes: T[]) {
  let prev = initial;
  return changes.map((c) => {
    const before = prev;
    prev = stateOf(c);
    return {
      ...c,
      fromScreens: before.screens,
      fromScreenDetails: before.details,
      fromSeats: before.seats,
      kind: screenChangeKind(before.screens, c.screens),
    };
  });
}
export type ScreenChangeRow = ReturnType<typeof withBefore<Doc<"screenChanges">>>[number];

/**
 * Throws if any change would change nothing from the state before it.
 * `self` is the change being recorded or edited; `action` names the cause for other changes.
 */
function checkChain(initial: ScreenState, changes: ChangeValues[], action: string, self?: ChangeValues) {
  let prev = initial;
  for (const c of changes) {
    if (sameState(prev, stateOf(c))) {
      throw new ConvexError(
        c === self
          ? "Nothing has changed from the screens before this change."
          : `${action} would leave the ${fmtDate(c.effectiveAt)} change with nothing changed. Edit or delete that change first.`,
      );
    }
    prev = stateOf(c);
  }
}

function cleanChange(args: ChangeValues, earliest: number | undefined, latest: number | undefined): ChangeValues {
  const screens = count(args.screens, "Number of screens")!;
  if (earliest !== undefined && args.effectiveAt < earliest) {
    throw new ConvexError(`The effective date cannot be before the previous change (${fmtDate(earliest)}).`);
  }
  if (latest !== undefined && args.effectiveAt > latest) {
    throw new ConvexError(`The effective date cannot be after the next change (${fmtDate(latest)}).`);
  }
  if (args.effectiveAt > Date.now() + 366 * DAY_MS) {
    throw new ConvexError("The effective date is too far in the future.");
  }
  return {
    screens,
    screenDetails: text(args.screenDetails),
    seats: count(args.seats, "Total seats"),
    reason: text(args.reason),
    effectiveAt: args.effectiveAt,
  };
}

/** The current screens are the latest change, or nothing (the declaration) when there are none. */
async function syncCurrent(ctx: MutationCtx, licenceId: Id<"licences">, chain: ChangeValues[]) {
  const last = chain.at(-1);
  await ctx.db.patch(licenceId, {
    currentScreens: last?.screens,
    currentScreenDetails: last?.screenDetails,
    currentSeats: last?.seats,
    updatedAt: Date.now(),
  });
}

/** Loads a change, its licence and the whole history, for editing or deleting. */
async function loadChange(ctx: MutationCtx, changeId: Id<"screenChanges">) {
  const change = await ctx.db.get(changeId);
  if (!change) throw new ConvexError("This screen change no longer exists.");
  const l = await ctx.db.get(change.licenceId);
  if (!l) throw new ConvexError("Licence not found.");
  const initial = initialOf(l);
  if (!initial) throw new ConvexError("This business has no declared screens.");
  const chain = await changesOf(ctx, l._id);
  const index = chain.findIndex((c) => c._id === change._id);
  return { change, l, initial, chain, index };
}

/**
 * Record a change of screens (upgrade, downgrade or modification). Administrators only.
 * The declaration stays as the initial state; this becomes the current state, and the change is kept in the history.
 */
export const recordScreenChange = mutation({
  args: { id: v.id("licences"), ...screenChangeArgs },
  handler: async (ctx, { id, ...args }) => {
    const user = await requireAdmin(ctx);
    const l = await ctx.db.get(id);
    if (!l) throw new ConvexError("Licence not found.");
    if (!hasScreens(l.category)) throw new ConvexError(`${l.category} licences have no screens.`);
    const initial = initialOf(l);
    if (!initial) throw new ConvexError("Record the declared number of screens first, under Edit particulars.");

    const chain = await changesOf(ctx, l._id);
    const c = cleanChange(args, chain.at(-1)?.effectiveAt, undefined);
    const next = [...chain, c];
    checkChain(initial, next, "", c);

    await ctx.db.insert("screenChanges", { licenceId: l._id, ...c, ...actorOf(user), at: Date.now() });
    await syncCurrent(ctx, l._id, next);
    const before = chain.at(-1)?.screens ?? initial.screens;
    await log(ctx, "screensChanged", l, actorOf(user), [
      `${fmtDate(c.effectiveAt)}: ${before} → ${c.screens} screens`,
    ]);
  },
});

/** Correct any change of screens. Administrators only. The old values are kept in the audit trail. */
export const editScreenChange = mutation({
  args: { changeId: v.id("screenChanges"), ...screenChangeArgs },
  handler: async (ctx, { changeId, ...args }) => {
    const user = await requireAdmin(ctx);
    const { change, l, initial, chain, index } = await loadChange(ctx, changeId);
    const c = cleanChange(args, chain[index - 1]?.effectiveAt, chain[index + 1]?.effectiveAt);
    const next: ChangeValues[] = chain.map((x, i) => (i === index ? c : x));
    checkChain(initial, next, "This correction", c);

    const diffs: string[] = [];
    const diff = (label: string, a: string | number | undefined, b: string | number | undefined) => {
      if (a !== b) diffs.push(`${label} ${show(a)} → ${show(b)}`);
    };
    diff("screens", change.screens, c.screens);
    diff("seats", change.seats, c.seats);
    diff("screen details", change.screenDetails, c.screenDetails);
    diff("reason", change.reason, c.reason);
    if (change.effectiveAt !== c.effectiveAt) diffs.push(`date ${fmtDate(change.effectiveAt)} → ${fmtDate(c.effectiveAt)}`);
    if (diffs.length === 0) return;

    await ctx.db.patch(change._id, c);
    await syncCurrent(ctx, l._id, next);
    await log(ctx, "screenChangeEdited", l, actorOf(user), [
      `Change of ${fmtDate(change.effectiveAt)}: ${diffs.join("; ")}`,
    ]);
  },
});

/** Delete any change of screens. Administrators only. The changes after it then start from the one before it. */
export const deleteScreenChange = mutation({
  args: { changeId: v.id("screenChanges") },
  handler: async (ctx, { changeId }) => {
    const user = await requireAdmin(ctx);
    const { change, l, initial, chain, index } = await loadChange(ctx, changeId);
    const next = chain.filter((_, i) => i !== index);
    checkChain(initial, next, "Deleting this change");

    const before = chain[index - 1]?.screens ?? initial.screens;
    await ctx.db.delete(change._id);
    await syncCurrent(ctx, l._id, next);
    await log(ctx, "screenChangeDeleted", l, actorOf(user), [
      `Deleted change of ${fmtDate(change.effectiveAt)}: ${before} → ${change.screens} screens, seats ${show(change.seats)}${change.reason ? `, reason "${show(change.reason)}"` : ""}`,
    ]);
  },
});

/** Revoke a licence, giving the reason. Administrators only. It can be undone with `reinstate`. */
export const revoke = mutation({
  args: { id: v.id("licences"), reason: v.string() },
  handler: async (ctx, { id, reason }) => {
    const user = await requireAdmin(ctx);
    const l = await ctx.db.get(id);
    if (!l) throw new ConvexError("Licence not found.");
    if (l.status === "revoked") return;
    const why = reason.trim();
    if (why.length < 5) throw new ConvexError("Give the reason for revoking this licence.");
    const now = Date.now();
    await ctx.db.patch(id, {
      status: "revoked",
      revocation: { reason: why, at: now, by: actorName(user), byId: user._id, previousStatus: l.status },
      updatedAt: now,
    });
    await log(ctx, "revoked", l, actorOf(user), [`Reason: ${show(why)}`]);
  },
});

/** Undo a revocation: the licence goes back to the status it had, with its dates unchanged. */
export const reinstate = mutation({
  args: { id: v.id("licences"), note: v.optional(v.string()) },
  handler: async (ctx, { id, note }) => {
    const user = await requireAdmin(ctx);
    const l = await ctx.db.get(id);
    if (!l) throw new ConvexError("Licence not found.");
    if (l.status !== "revoked") throw new ConvexError("This licence is not revoked.");
    // Licences revoked before reasons were recorded: a pending application never got a term.
    const status = l.revocation?.previousStatus ?? (l.expiresAt <= l.issuedAt ? "pending" : "active");
    await ctx.db.patch(id, { status, revocation: undefined, updatedAt: Date.now() });
    const n = text(note);
    await log(ctx, "reinstated", l, actorOf(user), n ? [`Note: ${show(n)}`] : undefined);
    return status;
  },
});

/** The audit trail. Super admins only. */
/** One page of the audit trail, newest first. Read it with `usePaginatedQuery`. */
export const activity = query({
  args: { paginationOpts: paginationOptsValidator },
  handler: async (ctx, { paginationOpts }) => {
    await requireSuperAdmin(ctx);
    const result = await ctx.db
      .query("activity")
      .withIndex("by_at")
      .order("desc")
      .paginate({ ...paginationOpts, numItems: Math.min(paginationOpts.numItems, 200) });
    return { ...result, page: await withActorInfo(ctx, result.page) };
  },
});
