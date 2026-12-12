import { query } from "./_generated/server";
import { requireUser } from "./lib/auth";
import { BANDS, ZONES, bandOf, daysLeft, isSuperAdmin, type Band, type Zone } from "./lib/domain";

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

    const thisMonth = monthKey(now);
    const expiringByMonth = new Array<number>(MONTHS).fill(0);

    for (const l of licences) {
      const band = bandOf(l, now);
      if (band === null) continue;
      bands[band]++;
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
      attentionCount: bands.due30 + bands.expired,
      latest,
    };
  },
});
