import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const zone = v.union(
  v.literal("FCT"),
  v.literal("North Central"),
  v.literal("North East"),
  v.literal("North West"),
  v.literal("South East"),
  v.literal("South South"),
  v.literal("South West"),
);

export const category = v.union(
  v.literal("Distributor"),
  v.literal("Exhibitor"),
  v.literal("Exhibitor premises"),
  v.literal("Sub-urban"),
  v.literal("Drive-in cinema"),
  v.literal("Viewing centre"),
);

export const licenceType = v.union(
  v.literal("National"),
  v.literal("Regional"),
  v.literal("Online"),
  v.literal("Community"),
);

export const licenceStatus = v.union(
  v.literal("active"),
  v.literal("pending"),
  v.literal("revoked"),
);

export default defineSchema({
  users: defineTable({
    name: v.optional(v.string()),
    role: v.union(v.literal("admin"), v.literal("staff")),
    /**
     * An administrator who can also change licence numbers and manage other super admins.
     * The first account is one; only a super admin can make another.
     */
    superAdmin: v.optional(v.boolean()),
    createdAt: v.number(),
    /** Deactivated accounts cannot sign in or call any function. */
    disabled: v.optional(v.boolean()),
    /** Set when an administrator issues a temporary password. */
    mustChangePassword: v.optional(v.boolean()),
    /** A temporary password stops working after this time. */
    tempPasswordExpiresAt: v.optional(v.number()),
    createdBy: v.optional(v.id("users")),
  }),

  licences: defineTable({
    /** Unset when the number is not known yet (e.g. records imported from the old database). */
    licenceNo: v.optional(v.string()),
    holder: v.string(),
    category,
    /** Set only for categories that have types (Distributor, Exhibitor). */
    licenceType: v.optional(licenceType),
    zone,
    state: v.string(),
    address: v.string(),
    /** Proprietor, manager or other person the department deals with. */
    contactPerson: v.optional(v.string()),
    contactRole: v.optional(v.string()),
    phone: v.optional(v.string()),
    email: v.optional(v.string()),
    /** Cinema chain the premises belongs to. Not used for distributors. */
    chain: v.optional(v.string()),
    /** Screens as first declared. Shown as "Initial …" once a change of screens is recorded. */
    originalScreens: v.optional(v.number()),
    originalScreenDetails: v.optional(v.string()),
    originalSeats: v.optional(v.number()),
    /** Set only by an approved change of screens (see screenChanges). Unset means no change yet. */
    currentScreens: v.optional(v.number()),
    currentScreenDetails: v.optional(v.string()),
    currentSeats: v.optional(v.number()),
    remarks: v.optional(v.string()),
    issuedAt: v.number(),
    expiresAt: v.number(),
    status: licenceStatus,
    updatedAt: v.number(),
  })
    .index("by_licenceNo", ["licenceNo"])
    .index("by_expiresAt", ["expiresAt"])
    .searchIndex("search_holder", {
      searchField: "holder",
      filterFields: ["zone", "status"],
    }),

  activity: defineTable({
    kind: v.union(
      v.literal("issued"),
      v.literal("renewed"),
      v.literal("submitted"),
      v.literal("approved"),
      v.literal("revoked"),
      v.literal("updated"),
      v.literal("screensChanged"),
      v.literal("screenChangeEdited"),
      v.literal("screenChangeDeleted"),
    ),
    licenceId: v.id("licences"),
    holder: v.string(),
    licenceNo: v.optional(v.string()),
    zone,
    actor: v.string(),
    at: v.number(),
    /** For "updated": labels of the particulars that changed. */
    fields: v.optional(v.array(v.string())),
  })
    .index("by_at", ["at"])
    .index("by_licence", ["licenceId", "at"]),

  /** Every change of screens (upgrade, downgrade or modification) a business has made. */
  screenChanges: defineTable({
    licenceId: v.id("licences"),
    // Only the state after the change is stored. The state before it, and whether it was an
    // upgrade or downgrade, is worked out from the previous change (see convex/licences.ts).
    screens: v.number(),
    screenDetails: v.optional(v.string()),
    seats: v.optional(v.number()),
    reason: v.optional(v.string()),
    effectiveAt: v.number(),
    actor: v.string(),
    at: v.number(),
  }).index("by_licence", ["licenceId", "effectiveAt"]),
});
