import { v } from "convex/values";
import { query } from "./_generated/server";
import { bandOf, daysLeft, licenceNoError, normalizeLicenceNo } from "./lib/domain";

/**
 * Public licence check: anyone can look up a licence by its exact number, without signing in.
 * Only what a member of the public needs to confirm a licence is returned. Contact details,
 * remarks and the audit trail stay behind sign-in. There is no partial or name search, so the
 * register cannot be browsed from here.
 */
export const byNumber = query({
  args: { licenceNo: v.string() },
  handler: async (ctx, args) => {
    const licenceNo = normalizeLicenceNo(args.licenceNo);
    if (licenceNoError(licenceNo)) return null;
    const l = await ctx.db
      .query("licences")
      .withIndex("by_licenceNo", (q) => q.eq("licenceNo", licenceNo))
      .first();
    if (!l) return null;
    const now = Date.now();
    // The current screens are set only once a change of screens is recorded; until then the declaration stands.
    const changed = l.currentScreens !== undefined;
    return {
      licenceNo,
      holder: l.holder,
      category: l.category,
      licenceType: l.licenceType,
      address: l.address,
      state: l.state,
      zone: l.zone,
      chain: l.chain,
      screens: changed ? l.currentScreens : l.originalScreens,
      screenDetails: changed ? l.currentScreenDetails : l.originalScreenDetails,
      seats: changed ? l.currentSeats : l.originalSeats,
      issuedAt: l.issuedAt,
      expiresAt: l.expiresAt,
      status: l.status,
      band: bandOf(l, now),
      daysLeft: daysLeft(l.expiresAt, now),
    };
  },
});
