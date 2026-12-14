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
    /**
     * viewer: read-only, for occasional visitors such as the Executive Director. They sign in with
     * the password an administrator gives them (no change is asked for), and access ends at
     * accessExpiresAt until an administrator grants more.
     */
    role: v.union(v.literal("admin"), v.literal("staff"), v.literal("viewer")),
    /**
     * An administrator who can also change licence numbers, create accounts and see the
     * audit trail. Only a system administrator can make or remove one.
     */
    superAdmin: v.optional(v.boolean()),
    /**
     * The top level: everything a super admin can do, and the only one who can make or
     * remove super admins. Created and removed from the CLI only (users:createSystemAdmin,
     * users:grantSystemAdmin, users:revokeSystemAdmin).
     */
    systemAdmin: v.optional(v.boolean()),
    createdAt: v.number(),
    /** Deactivated accounts cannot sign in or call any function. */
    disabled: v.optional(v.boolean()),
    /** Set when an administrator issues a temporary password. */
    mustChangePassword: v.optional(v.boolean()),
    /** A temporary password stops working after this time. */
    tempPasswordExpiresAt: v.optional(v.number()),
    /** Viewers only: sign-in and every function stop working after this time. */
    accessExpiresAt: v.optional(v.number()),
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
    /** Set while the licence is revoked; cleared when the revocation is undone. */
    revocation: v.optional(
      v.object({
        reason: v.string(),
        at: v.number(),
        by: v.string(),
        byId: v.optional(v.id("users")),
        /** The status the licence goes back to if the revocation is undone. */
        previousStatus: v.union(v.literal("active"), v.literal("pending")),
      }),
    ),
    updatedAt: v.number(),
  })
    .index("by_licenceNo", ["licenceNo"])
    .index("by_expiresAt", ["expiresAt"])
    // The register's zone and category filters, each kept in expiry order.
    .index("by_zone_expiresAt", ["zone", "expiresAt"])
    .index("by_category_expiresAt", ["category", "expiresAt"])
    .index("by_zone_category_expiresAt", ["zone", "category", "expiresAt"])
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
      v.literal("reinstated"),
      v.literal("renewalUndone"),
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
    /**
     * The account that acted, beside the name copied in at the time. Kept after the account
     * is deleted, so the name can still be traced to it. Unset on entries made before it was recorded.
     */
    actorId: v.optional(v.id("users")),
    at: v.number(),
    /** For "updated": labels of the particulars that changed. */
    fields: v.optional(v.array(v.string())),
    /** For "renewed": set when the renewal was later undone, so it is not counted. */
    undoneAt: v.optional(v.number()),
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
    actorId: v.optional(v.id("users")),
    at: v.number(),
  }).index("by_licence", ["licenceId", "effectiveAt"]),

  /** Renewals marked by administrators once the fee was paid. Undoing one deletes it (the activity log keeps it). */
  renewals: defineTable({
    licenceId: v.id("licences"),
    /** The expiry date before this renewal, restored if it is undone. */
    previousExpiresAt: v.number(),
    startsAt: v.number(),
    expiresAt: v.number(),
    paymentRef: v.optional(v.string()),
    actor: v.string(),
    actorId: v.optional(v.id("users")),
    at: v.number(),
    /** The "renewed" activity entry, marked as undone if the renewal is undone. */
    activityId: v.id("activity"),
  }).index("by_licence", ["licenceId", "at"]),

  /**
   * Changes to staff accounts: created, role changed, deactivated, deleted and so on.
   * Names and usernames are copied in, so entries still read correctly after an account is deleted.
   */
  staffChanges: defineTable({
    kind: v.union(
      v.literal("created"),
      v.literal("roleChanged"),
      v.literal("superAdminGranted"),
      v.literal("superAdminRemoved"),
      v.literal("systemAdminGranted"),
      v.literal("systemAdminRemoved"),
      v.literal("passwordReset"),
      v.literal("accessExtended"),
      v.literal("deactivated"),
      v.literal("reactivated"),
      v.literal("deleted"),
    ),
    /** The account changed. Kept after the account is deleted. */
    subjectId: v.id("users"),
    subjectName: v.string(),
    subjectUsername: v.optional(v.string()),
    /** Who made the change: a name, or "Command line" for the CLI functions. */
    actor: v.string(),
    /** Unset for changes made from the command line. */
    actorId: v.optional(v.id("users")),
    at: v.number(),
    detail: v.optional(v.string()),
  })
    .index("by_at", ["at"])
    .index("by_subject", ["subjectId", "at"]),
});
