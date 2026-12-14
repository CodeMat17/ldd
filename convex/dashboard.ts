import { query } from "./_generated/server";
import { requireUser } from "./lib/auth";
import {
  BANDS,
  CATEGORIES,
  CINEMA_CATEGORIES,
  ZONES,
  bandOf,
  daysLeft,
  hasScreens,
  isCinema,
  isSuperAdmin,
  type Band,
  type Category,
  type Zone,
} from "./lib/domain";

const MONTHS = 12;

function monthKey(t: number) {
  const d = new Date(t);
  return d.getFullYear() * 12 + d.getMonth();
}

export const overview = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const now = Date.now();
    const licences = await ctx.db.query("licences").collect();

    const bands = Object.fromEntries(BANDS.map((b) => [b, 0])) as Record<Band, number>;
    const zones = Object.fromEntries(
      ZONES.map((z) => [z, { total: 0, current: 0, attention: 0 }]),
    ) as Record<Zone, { total: number; current: number; attention: number }>;
    const upcoming: {
      _id: string;
      holder: string;
      licenceNo?: string;
      zone: Zone;
      expiresAt: number;
      daysLeft: number;
      band: Band;
    }[] = [];

    // Licences per category and zone, and the screens in force now (the latest change of
    // screens, or the declaration). Counted like "Registered": pending included, revoked left out.
    const zeroByZone = () => Object.fromEntries(ZONES.map((z) => [z, 0])) as Record<Zone, number>;
    const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, zeroByZone()])) as Record<Category, Record<Zone, number>>;
    const screensByCategory = Object.fromEntries(CATEGORIES.map((c) => [c, zeroByZone()])) as Record<Category, Record<Zone, number>>;
    let screensTotal = 0;
    let seatsTotal = 0;
    let premises = 0;
    let premisesWithoutScreens = 0;

    // Cinemas (see CINEMA_CATEGORIES), per category and per state. Counted like "Registered".
    const cinemasByCategory = Object.fromEntries(CINEMA_CATEGORIES.map((c) => [c, 0])) as Record<Category, number>;
    const cinemasByState = new Map<string, { state: string; zone: Zone; count: number }>();
    let cinemasTotal = 0;

    // Records missing details staff should fill in. Counted like "Registered".
    const gaps = { noLicenceNo: 0, noContact: 0, noAddress: 0 };
    let revoked = 0;

    const thisMonth = monthKey(now);
    const expiringByMonth = new Array<number>(MONTHS).fill(0);

    for (const l of licences) {
      const band = bandOf(l, now);
      if (band === null) {
        revoked++;
        continue;
      }
      bands[band]++;
      byCategory[l.category][l.zone]++;
      if (isCinema(l.category)) {
        cinemasTotal++;
        cinemasByCategory[l.category]++;
        const s = cinemasByState.get(l.state) ?? { state: l.state, zone: l.zone, count: 0 };
        s.count++;
        cinemasByState.set(l.state, s);
      }
      if (!l.licenceNo) gaps.noLicenceNo++;
      if (!l.phone?.trim() && !l.email?.trim()) gaps.noContact++;
      if (!l.address.trim()) gaps.noAddress++;
      if (hasScreens(l.category)) {
        premises++;
        const screens = l.currentScreens ?? l.originalScreens;
        const seats = l.currentScreens !== undefined ? l.currentSeats : l.originalSeats;
        if (screens === undefined) premisesWithoutScreens++;
        else {
          screensByCategory[l.category][l.zone] += screens;
          screensTotal += screens;
        }
        seatsTotal += seats ?? 0;
      }
      const z = zones[l.zone];
      z.total++;
      if (band === "valid" || band === "due90" || band === "due60") z.current++;
      if (band === "due30" || band === "expired") z.attention++;
      if (band === "due30" || band === "due60" || band === "due90") {
        upcoming.push({
          _id: l._id,
          holder: l.holder,
          licenceNo: l.licenceNo,
          zone: l.zone,
          expiresAt: l.expiresAt,
          daysLeft: daysLeft(l.expiresAt, now),
          band,
        });
      }
      if (l.status === "active") {
        // Expiries over the coming twelve months, this month first.
        const idx = monthKey(l.expiresAt) - thisMonth;
        if (idx >= 0 && idx < MONTHS) expiringByMonth[idx]++;
      }
    }
    upcoming.sort((a, b) => a.expiresAt - b.expiresAt);

    // Monthly issued + renewed, from the activity log.
    const since = new Date(new Date(now).getFullYear(), new Date(now).getMonth() - (MONTHS - 1), 1).getTime();
    const recentActivity = await ctx.db
      .query("activity")
      .withIndex("by_at", (q) => q.gte("at", since))
      .collect();
    const monthly = Array.from({ length: MONTHS }, (_, i) => {
      const d = new Date(new Date(now).getFullYear(), new Date(now).getMonth() - (MONTHS - 1 - i), 1);
      return { month: d.getTime(), issued: 0, renewed: 0 };
    });
    for (const a of recentActivity) {
      const idx = MONTHS - 1 - (thisMonth - monthKey(a.at));
      if (idx < 0 || idx >= MONTHS) continue;
      if (a.kind === "approved" || a.kind === "issued") monthly[idx].issued++;
      if (a.kind === "renewed" && a.undoneAt === undefined) monthly[idx].renewed++;
    }

    const activeCount = bands.valid + bands.due90 + bands.due60 + bands.due30 + bands.expired;
    const inForce = activeCount - bands.expired;
    const complianceRate = activeCount === 0 ? null : inForce / activeCount;

    // The audit trail is for super admins only; the monthly counts above are not.
    const latest = isSuperAdmin(user) ? recentActivity.sort((a, b) => b.at - a.at).slice(0, 8) : null;

    return {
      generatedAt: now,
      totalRegistered: activeCount + bands.pending,
      inForce,
      complianceRate,
      bands,
      zones: ZONES.map((zone) => ({ zone, ...zones[zone] })),
      monthly,
      expiringByMonth,
      upcoming: upcoming.slice(0, 8),
      /** Licences per category, counts in ZONES order. */
      categories: CATEGORIES.map((category) => ({
        category,
        zones: ZONES.map((z) => byCategory[category][z]),
      })),
      screens: {
        total: screensTotal,
        seats: seatsTotal,
        /** Licences of the categories that operate screens. */
        premises,
        /** Of those, how many have no screen figures on record. */
        premisesWithoutScreens,
        /** Screens per category that operates screens, in ZONES order. */
        byCategory: CATEGORIES.filter(hasScreens).map((category) => ({
          category,
          zones: ZONES.map((z) => screensByCategory[category][z]),
        })),
      },
      cinemas: {
        total: cinemasTotal,
        byCategory: CINEMA_CATEGORIES.map((category) => ({ category, count: cinemasByCategory[category] })),
        /** Every state with at least one cinema, most first. */
        byState: [...cinemasByState.values()].sort((a, b) => b.count - a.count || a.state.localeCompare(b.state)),
      },
      /** Licences missing details. noScreens: cinemas and exhibitors with no screen figures. */
      gaps: { ...gaps, noScreens: premisesWithoutScreens },
      /** Revoked licences, left out of every other figure. */
      revoked,
      attentionCount: bands.due30 + bands.expired,
      latest,
    };
  },
});
