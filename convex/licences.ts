import { ConvexError, v } from "convex/values";
import { mutation, query, type MutationCtx, type QueryCtx } from "./_generated/server";
import type { Doc, Id } from "./_generated/dataModel";
import { category, licenceType, zone } from "./schema";
import { actorName, requireAdmin, requireSuperAdmin, requireUser } from "./lib/auth";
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
  licenceNoError,
  licencePrefix,
  normalizeLicenceNo,
  screenChangeKind,
  serialError,
  zoneOfState,
  type Band,
  type Category,
  type ParticularKey,
  type RegistrationKey,
} from "./lib/domain";

const LIST_LIMIT = 400;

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

export const list = query({
  args: {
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
    includeRevoked: v.optional(v.boolean()),
  },
  handler: async (ctx, args) => {
    await requireUser(ctx);
    const now = Date.now();
    const term = args.search?.trim();

    let docs: Doc<"licences">[];
    if (term) {
      // Licence numbers are matched exactly; everything else goes to full-text search.
      const byNo = await ctx.db
        .query("licences")
        .withIndex("by_licenceNo", (q) => q.eq("licenceNo", term.toUpperCase()))
        .first();
      docs = byNo
        ? [byNo]
        : await ctx.db
            .query("licences")
            .withSearchIndex("search_holder", (q) => {
              const s = q.search("holder", term);
              return args.zone ? s.eq("zone", args.zone) : s;
            })
            .take(LIST_LIMIT);
    } else {
      docs = await ctx.db
        .query("licences")
        .withIndex("by_expiresAt")
        .order("asc")
        .collect();
    }

    const bandSet = args.bands?.length ? new Set<Band>(args.bands) : null;
    const rows = [];
    for (const d of docs) {
      if (args.zone && d.zone !== args.zone) continue;
      if (args.category && d.category !== args.category) continue;
      if (d.status === "revoked" && !args.includeRevoked) continue;
      const row = withBand(d, now);
      if (bandSet && (row.band === null || !bandSet.has(row.band))) continue;
      rows.push(row);
      if (rows.length >= LIST_LIMIT) break;
    }
    return { rows, truncated: rows.length >= LIST_LIMIT };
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
      ? await ctx.db
          .query("activity")
          .withIndex("by_licence", (q) => q.eq("licenceId", id))
          .order("desc")
          .take(20)
      : null;
    const initial = initialOf(doc);
    // Newest first for display.
    const screenChanges = initial ? withBefore(initial, await changesOf(ctx, id)).reverse() : [];
    return { licence: withBand(doc, Date.now()), history, screenChanges };
  },
});

/**
 * Builds the licence number from the entered serial, and checks that it is valid and not already taken.
 * A blank serial means the number is not known yet: the licence is recorded without one.
 */
async function licenceNoFor(
  ctx: MutationCtx,
  cat: Doc<"licences">["category"],
  type: Doc<"licences">["licenceType"],
  rawSerial: string | undefined,
) {
  if (!rawSerial?.trim()) return undefined;
  const error = serialError(rawSerial);
  if (error) throw new ConvexError(error);
  const licenceNo = licencePrefix(cat, type, new Date().getFullYear()) + rawSerial.trim();
  await assertLicenceNoFree(ctx, licenceNo);
  return licenceNo;
}

async function log(
  ctx: MutationCtx,
  kind: Doc<"activity">["kind"],
  l: Doc<"licences">,
  actor: string,
  fields?: string[],
) {
  await ctx.db.insert("activity", {
    kind,
    licenceId: l._id,
    holder: l.holder,
    licenceNo: l.licenceNo,
    zone: l.zone,
    actor,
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
    ...particulars,
  },
  handler: async (ctx, { serial, ...args }) => {
    const user = await requireUser(ctx);
    const holder = args.holder.trim();
    if (holder.length < 3) throw new ConvexError("Enter the licence holder's name.");
    const details = cleanParticulars(args, args.category);
    const typeError = checkLicenceType(args.category, args.licenceType);
    if (typeError) throw new ConvexError(typeError);
    const z = zoneOfState(args.state);
    if (!z) throw new ConvexError("Choose a valid state.");

    const licenceNo = await licenceNoFor(ctx, args.category, args.licenceType, serial);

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
    await log(ctx, "submitted", (await ctx.db.get(id))!, actorName(user));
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
    await log(ctx, "approved", l, actorName(user));
  },
});

/** Renew for one year: from the current expiry date, or from today if it has lapsed. */
export const renew = mutation({
  args: { id: v.id("licences") },
  handler: async (ctx, { id }) => {
    const user = await requireUser(ctx);
    const l = await ctx.db.get(id);
    if (!l) throw new ConvexError("Licence not found.");
    if (l.status !== "active") throw new ConvexError("Only active licences can be renewed.");
    const now = Date.now();
    const expiresAt = Math.max(now, l.expiresAt) + LICENCE_TERM_MS;
    await ctx.db.patch(id, { expiresAt, updatedAt: now });
    await log(ctx, "renewed", l, actorName(user));
    return expiresAt;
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
 * `licenceNo` is optional: leave it out to keep the number. Any staff member can fill in a missing number;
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
    licenceNo: v.optional(v.string()),
    ...particulars,
  },
  handler: async (
    ctx,
    { id, holder: rawHolder, category: cat, licenceType: type, state, licenceNo: rawNo, ...input },
  ) => {
    const user = await requireUser(ctx);
    const l = await ctx.db.get(id);
    if (!l) throw new ConvexError("Licence not found.");

    const licenceNo = rawNo === undefined ? l.licenceNo : normalizeLicenceNo(rawNo) || undefined;
    const noChanged = licenceNo !== l.licenceNo;
    if (noChanged) {
      if (l.licenceNo !== undefined && !isSuperAdmin(user)) {
        throw new ConvexError("Only a super admin can change the licence number.");
      }
      if (licenceNo === undefined) throw new ConvexError("A recorded licence number cannot be removed, only corrected.");
      const noError = licenceNoError(licenceNo);
      if (noError) throw new ConvexError(noError);
      await assertLicenceNoFree(ctx, licenceNo, id);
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
    await log(ctx, "updated", { ...l, ...patch }, actorName(user), fields);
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

    await ctx.db.insert("screenChanges", { licenceId: l._id, ...c, actor: actorName(user), at: Date.now() });
    await syncCurrent(ctx, l._id, next);
    const before = chain.at(-1)?.screens ?? initial.screens;
    await log(ctx, "screensChanged", l, actorName(user), [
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
    await log(ctx, "screenChangeEdited", l, actorName(user), [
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
    await log(ctx, "screenChangeDeleted", l, actorName(user), [
      `Deleted change of ${fmtDate(change.effectiveAt)}: ${before} → ${change.screens} screens, seats ${show(change.seats)}${change.reason ? `, reason "${show(change.reason)}"` : ""}`,
    ]);
  },
});

export const revoke = mutation({
  args: { id: v.id("licences") },
  handler: async (ctx, { id }) => {
    const user = await requireAdmin(ctx);
    const l = await ctx.db.get(id);
    if (!l) throw new ConvexError("Licence not found.");
    if (l.status === "revoked") return;
    await ctx.db.patch(id, { status: "revoked", updatedAt: Date.now() });
    await log(ctx, "revoked", l, actorName(user));
  },
});

/** The audit trail. Super admins only. */
export const activity = query({
  args: { limit: v.optional(v.number()) },
  handler: async (ctx, { limit }) => {
    await requireSuperAdmin(ctx);
    return await ctx.db
      .query("activity")
      .withIndex("by_at")
      .order("desc")
      .take(Math.min(limit ?? 100, 500));
  },
});
