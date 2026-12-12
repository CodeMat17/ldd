// Demo data for development. Run with:  npx convex run seed:run
// Fill the newer particulars (contact, chain, screens, remarks, screen changes) on
// licences seeded before they existed:   npx convex run seed:particulars
// Remove it all again with:              npx convex run seed:clear
import { v } from "convex/values";
import { internalMutation, type MutationCtx } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import {
  CATEGORIES,
  DAY_MS,
  LICENCE_TERM_MS,
  STATES_BY_ZONE,
  TYPES_BY_CATEGORY,
  ZONES,
  hasScreens,
  licencePrefix,
  SERIAL_DIGITS,
  type Category,
} from "./lib/domain";

const ACTOR = "Demo import";

const FIRST = [
  "Silverline", "Royal Crest", "Unity", "Bright Star", "Heritage", "Eagle Eye",
  "Golden Gate", "Northgate", "Riverside", "Palm Grove", "Zenith Reel",
  "Crownfield", "Sahel", "Delta Wave", "Lagoon", "Harmattan", "Kola Nut",
  "Savannah", "Ivory Coast Road", "Cedar", "Baobab", "New Dawn", "Mainland",
  "Plateau Vista", "Confluence", "Atlantic", "Emerald", "Benin Bronze",
];
const SUFFIX: Record<Category, string[]> = {
  Distributor: ["Films Ltd", "Pictures Distribution", "Media Distribution Co."],
  Exhibitor: ["Cinemas", "Film House", "Screens Ltd"],
  "Exhibitor premises": ["Cinema Complex", "Film Hall", "Picture House"],
  "Sub-urban": ["Community Cinema", "Film Centre", "Movie Hall"],
  "Drive-in cinema": ["Drive-In", "Open Air Cinema", "Drive-In Theatre"],
  "Viewing centre": ["Viewing Centre", "Film Viewing Hall", "Screening Centre"],
};
const STREETS = [
  "Ahmadu Bello Way", "Awolowo Road", "Market Road", "Hospital Road",
  "Station Road", "Ring Road", "Airport Road", "Stadium Road", "Broad Street",
];

// ---- Particulars ------------------------------------------------------------
// All names below are invented for demo use.

const CHAINS = [
  "Starlight Cinemas", "Reelhouse", "CineVista", "Marquee Screens", "Lumen Pictures",
  "Grand Frame Cinemas", "Orbit Cinemas", "Matinee Group",
];
const MAIL_HOSTS = ["gmail.com", "yahoo.com", "outlook.com"];
const FORMATS = ["2D", "2D", "2D", "3D", "3D", "4DX", "Premium large format"];
const REMARKS = [
  "Fire safety certificate sighted at last inspection.",
  "Premises inspected; seating plan matches declaration.",
  "Owner requested a reminder by email before renewal.",
  "Change of management notified in writing.",
  "Emergency exits signage to be improved before next inspection.",
  "Air-conditioning in Screen 2 under repair at last visit.",
  "Operates weekend screenings only.",
  "Awaiting updated CAC documents.",
];
const UPGRADE_REASONS = [
  "Extension completed: new halls added.",
  "Took over the adjoining building.",
  "Converted the event hall into screens.",
];
const DOWNGRADE_REASONS = [
  "Screen closed for conversion to an event hall.",
  "Hall damaged by flooding; closed.",
  "Part of the building returned to the landlord.",
];
const MODIFICATION_REASONS = [
  "Projection upgraded; formats changed.",
  "Screen refitted with new seating.",
  "Refurbishment: seating and projection changed.",
];

type Rand = () => number;
type Screen = { seats: number; format: string };
type State = { screens: Screen[] };

function between(rand: Rand, lo: number, hi: number) {
  return lo + Math.floor(rand() * (hi - lo + 1));
}

/** How many screens, and seats per screen, each category typically has. */
const SCREEN_RANGE: Record<Category, { screens: [number, number]; seats: [number, number] }> = {
  Distributor: { screens: [0, 0], seats: [0, 0] },
  Exhibitor: { screens: [3, 8], seats: [80, 260] },
  "Exhibitor premises": { screens: [2, 6], seats: [80, 240] },
  "Sub-urban": { screens: [1, 2], seats: [50, 150] },
  "Drive-in cinema": { screens: [1, 2], seats: [120, 300] },
  "Viewing centre": { screens: [1, 3], seats: [30, 120] },
};

function newScreen(rand: Rand, cat: Category): Screen {
  const r = SCREEN_RANGE[cat];
  return {
    seats: Math.round(between(rand, r.seats[0], r.seats[1]) / 10) * 10,
    format: cat === "Drive-in cinema" ? "Open-air 2D" : rand() < 0.5 ? "2D" : FORMATS[Math.floor(rand() * FORMATS.length)],
  };
}

const describe = (st: State) => st.screens.map((x, i) => `Screen ${i + 1} – ${x.seats} seats, ${x.format}`).join("\n");
const totalSeats = (st: State) => st.screens.reduce((a, x) => a + x.seats, 0);

function fmtDate(t: number) {
  return new Date(t).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "Africa/Lagos" });
}

/** Contact details, chain, declared screens, remarks and some upgrades/downgrades for one licence. */
async function seedParticulars(ctx: MutationCtx, l: Doc<"licences">, rand: Rand, now: number) {
  const slug = l.holder.toLowerCase().replace(/[^a-z0-9]+/g, "").slice(0, 18);
  const email =
    rand() < 0.75
      ? rand() < 0.5
        ? `info@${slug}.com.ng`
        : `${slug}${between(rand, 1, 99)}@${MAIL_HOSTS[Math.floor(rand() * MAIL_HOSTS.length)]}`
      : undefined;
  const remarks = rand() < 0.3 ? REMARKS[Math.floor(rand() * REMARKS.length)] : undefined;

  if (!hasScreens(l.category)) {
    await ctx.db.patch(l._id, { email, remarks });
    return 0;
  }
  // Some pending applications have not declared their screens yet.
  if (l.status === "pending" && rand() < 0.4) {
    await ctx.db.patch(l._id, { email, remarks });
    return 0;
  }

  const chain =
    (l.category === "Exhibitor" || l.category === "Exhibitor premises") && rand() < 0.6
      ? CHAINS[Math.floor(rand() * CHAINS.length)]
      : undefined;
  const r = SCREEN_RANGE[l.category];
  let st: State = { screens: Array.from({ length: between(rand, r.screens[0], r.screens[1]) }, () => newScreen(rand, l.category)) };
  const declared = st;

  // About a quarter of active businesses have changed their screens since, a few of them twice.
  const changes: { st: State; reason: string; at: number; from: number }[] = [];
  if (l.status === "active") {
    const n = rand() < 0.25 ? (rand() < 0.3 ? 2 : 1) : 0;
    const start = Math.min(l.issuedAt, now) - between(rand, 60, 700) * DAY_MS;
    let at = start;
    for (let i = 0; i < n; i++) {
      at += between(rand, 60, Math.max(61, Math.floor((now - at) / DAY_MS / (n - i)))) * DAY_MS;
      if (at > now) break;
      at = new Date(new Date(at).setHours(0, 0, 0, 0)).getTime();
      const roll = rand();
      let next: State;
      let reason: string;
      if (roll < 0.55 || st.screens.length === 1) {
        const add = between(rand, 1, l.category === "Exhibitor" ? 3 : 1);
        next = { screens: [...st.screens, ...Array.from({ length: add }, () => newScreen(rand, l.category))] };
        reason = UPGRADE_REASONS[Math.floor(rand() * UPGRADE_REASONS.length)];
      } else if (roll < 0.8) {
        next = { screens: st.screens.slice(0, -1) };
        reason = DOWNGRADE_REASONS[Math.floor(rand() * DOWNGRADE_REASONS.length)];
      } else {
        // Same number of screens; one is refitted with a new format and capacity.
        const i = Math.floor(rand() * st.screens.length);
        const old = st.screens[i];
        const refit = { seats: Math.max(30, old.seats + (rand() < 0.5 ? -30 : 40)), format: old.format === "3D" ? "4DX" : "3D" };
        next = { screens: st.screens.map((x, j) => (j === i ? refit : x)) };
        reason = MODIFICATION_REASONS[Math.floor(rand() * MODIFICATION_REASONS.length)];
      }
      changes.push({ st: next, reason, at, from: st.screens.length });
      st = next;
    }
  }

  const last = changes.at(-1)?.st;
  await ctx.db.patch(l._id, {
    email,
    remarks,
    chain,
    originalScreens: declared.screens.length,
    originalScreenDetails: describe(declared),
    originalSeats: totalSeats(declared),
    currentScreens: last?.screens.length,
    currentScreenDetails: last && describe(last),
    currentSeats: last && totalSeats(last),
  });
  for (const c of changes) {
    await ctx.db.insert("screenChanges", {
      licenceId: l._id,
      screens: c.st.screens.length,
      screenDetails: describe(c.st),
      seats: totalSeats(c.st),
      reason: c.reason,
      effectiveAt: c.at,
      actor: ACTOR,
      at: c.at,
    });
    await ctx.db.insert("activity", {
      kind: "screensChanged",
      licenceId: l._id,
      holder: l.holder,
      licenceNo: l.licenceNo,
      zone: l.zone,
      actor: ACTOR,
      at: c.at,
      fields: [`${fmtDate(c.at)}: ${c.from} → ${c.st.screens.length} screens`],
    });
  }
  return changes.length;
}

/** Fills the newer particulars on licences that have none of them yet. Never overwrites entered data. */
export const particulars = internalMutation({
  args: {},
  handler: async (ctx) => {
    let s = 20261211;
    const rand = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
    const now = Date.now();
    let filled = 0;
    let changes = 0;
    for (const l of await ctx.db.query("licences").collect()) {
      const untouched =
        l.email === undefined && l.chain === undefined && l.remarks === undefined && l.originalScreens === undefined;
      if (!untouched) continue;
      if (await ctx.db.query("screenChanges").withIndex("by_licence", (q) => q.eq("licenceId", l._id)).first()) continue;
      changes += await seedParticulars(ctx, l, rand, now);
      filled++;
    }
    return `Filled particulars on ${filled} licences, with ${changes} screen changes.`;
  },
});

export const run = internalMutation({
  args: { count: v.optional(v.number()) },
  handler: async (ctx, { count = 260 }) => {
    if (await ctx.db.query("licences").first()) {
      return "Licences already exist; seed skipped.";
    }
    let s = 20261210;
    const rand = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
    const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rand() * xs.length)];
    // Lagos and FCT carry more of the industry.
    const zoneWeights = [10, 16, 6, 12, 14, 14, 28];

    const now = Date.now();
    const seq: Record<string, number> = {};
    for (let i = 0; i < count; i++) {
      let r = rand() * zoneWeights.reduce((a, b) => a + b, 0);
      let zi = 0;
      while (r > zoneWeights[zi]) r -= zoneWeights[zi++];
      const zone = ZONES[zi];
      const state = zone === "South West" && rand() < 0.6 ? "Lagos" : pick(STATES_BY_ZONE[zone]);
      const category = pick(CATEGORIES);
      const types = TYPES_BY_CATEGORY[category];
      const licenceType = types.length ? pick(types) : undefined;

      const roll = rand();
      const status = roll < 0.07 ? "pending" : roll < 0.1 ? "revoked" : "active";
      // Most licences are comfortably in force; a tail is due or lapsed.
      const offsetDays =
        rand() < 0.72 ? 91 + Math.floor(rand() * 270) : -150 + Math.floor(rand() * 240);
      const expiresAt = status === "pending" ? now : now + offsetDays * DAY_MS;
      const issuedAt = status === "pending" ? now - Math.floor(rand() * 20) * DAY_MS : expiresAt - LICENCE_TERM_MS;

      const year = new Date(issuedAt).getFullYear();
      const prefix = licencePrefix(category, licenceType, year);
      seq[prefix] = (seq[prefix] ?? 0) + 1;

      const holder = `${pick(FIRST)} ${pick(SUFFIX[category])}`;
      const id = await ctx.db.insert("licences", {
        licenceNo: prefix + String(seq[prefix]).padStart(SERIAL_DIGITS, "0"),
        holder,
        category,
        licenceType,
        zone,
        state,
        address: `${1 + Math.floor(rand() * 120)} ${pick(STREETS)}, ${state}`,
        phone: `+234 80${Math.floor(rand() * 10)} ${String(Math.floor(rand() * 1e7)).padStart(7, "0").replace(/(\d{3})(\d{4})/, "$1 $2")}`,
        issuedAt,
        expiresAt,
        status,
        updatedAt: issuedAt,
      });
      const l = (await ctx.db.get(id))!;
      await seedParticulars(ctx, l, rand, now);
      const base = { licenceId: id, holder, licenceNo: l.licenceNo, zone, actor: ACTOR };
      if (status === "pending") {
        await ctx.db.insert("activity", { ...base, kind: "submitted", at: issuedAt });
      } else {
        await ctx.db.insert("activity", {
          ...base,
          kind: rand() < 0.65 ? "renewed" : "approved",
          at: Math.min(issuedAt, now),
        });
        if (status === "revoked") {
          await ctx.db.insert("activity", {
            ...base,
            kind: "revoked",
            at: now - Math.floor(rand() * 60) * DAY_MS,
          });
        }
      }
    }
    return `Seeded ${count} licences.`;
  },
});

export const clear = internalMutation({
  args: {},
  handler: async (ctx) => {
    for (const a of await ctx.db.query("activity").collect()) await ctx.db.delete(a._id);
    for (const c of await ctx.db.query("screenChanges").collect()) await ctx.db.delete(c._id);
    for (const l of await ctx.db.query("licences").collect()) await ctx.db.delete(l._id);
    return "Cleared licences, screen changes and activity.";
  },
});
