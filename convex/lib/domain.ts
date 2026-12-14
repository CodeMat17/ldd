// Shared domain rules. Imported by Convex functions and by the Next.js client,
// so keep this file free of server-only imports.

export const ZONES = [
  "North Central",
  "FCT",
  "North East",
  "North West",
  "South East",
  "South South",
  "South West",
] as const;
export type Zone = (typeof ZONES)[number];

export const CATEGORIES = [
  "Distributor",
  "Exhibitor",
  "Exhibitor premises",
  "Sub-urban",
  "Drive-in cinema",
  "Viewing centre",
] as const;
export type Category = (typeof CATEGORIES)[number];

export const CATEGORY_CODE: Record<Category, string> = {
  Distributor: "DST",
  Exhibitor: "EXH",
  "Exhibitor premises": "EXP",
  "Sub-urban": "SUB",
  "Drive-in cinema": "DIC",
  "Viewing centre": "VWC",
};

export const LICENCE_TYPES = ["National", "Regional", "Online", "Community"] as const;
export type LicenceType = (typeof LICENCE_TYPES)[number];

export const TYPE_CODE: Record<LicenceType, string> = {
  National: "NAT",
  Regional: "REG",
  Online: "ONL",
  Community: "COM",
};

/**
 * The categories that are cinemas: the physical premises where films are shown.
 * Exhibitor (the business licence) and Distributor are not counted as cinemas.
 */
export const CINEMA_CATEGORIES = [
  "Exhibitor premises",
  "Sub-urban",
  "Drive-in cinema",
  "Viewing centre",
] as const satisfies readonly Category[];

export function isCinema(category: Category) {
  return (CINEMA_CATEGORIES as readonly Category[]).includes(category);
}

/** Licence types offered under each category. An empty list means the category has no types. */
export const TYPES_BY_CATEGORY: Record<Category, readonly LicenceType[]> = {
  Distributor: ["National", "Regional", "Online"],
  Exhibitor: ["National", "Regional", "Community"],
  "Exhibitor premises": [],
  "Sub-urban": [],
  "Drive-in cinema": [],
  "Viewing centre": [],
};

/** Categories that operate screens. Chain, screens and seats apply only to these. */
export function hasScreens(category: Category) {
  return category !== "Distributor";
}

/**
 * Labels for the registration fields: who holds the licence, what kind it is, and where.
 * Category and type are part of the licence number, which keeps the code it was issued with.
 */
export const REGISTRATION_LABEL = {
  holder: "Licence holder",
  category: "Category",
  licenceType: "Licence type",
  state: "State",
} as const;
export type RegistrationKey = keyof typeof REGISTRATION_LABEL;

/**
 * Labels for the particulars edited with "Edit particulars", in display order.
 * The screen figures here are the declaration (initial state). Later changes of
 * screens are recorded separately, as screen changes.
 */
export const PARTICULAR_LABEL = {
  address: "Address",
  contactPerson: "Contact person",
  contactRole: "Contact person's role",
  phone: "Phone number",
  email: "Email",
  chain: "Chain",
  originalScreens: "Number of screens (as declared)",
  originalScreenDetails: "Screen details (as declared)",
  originalSeats: "Total seats (as declared)",
  remarks: "Remarks",
} as const;
export type ParticularKey = keyof typeof PARTICULAR_LABEL;

/** The declaration: only an administrator may correct it once it has been recorded. */
export const DECLARED_SCREENS: readonly ParticularKey[] = ["originalScreens", "originalScreenDetails", "originalSeats"];

/** Particulars that apply only to categories with screens. */
export const SCREEN_PARTICULARS: readonly ParticularKey[] = ["chain", ...DECLARED_SCREENS];

export type ScreenChangeKind = "upgrade" | "downgrade" | "modification";

export const SCREEN_CHANGE_LABEL: Record<ScreenChangeKind, string> = {
  upgrade: "Upgrade",
  downgrade: "Downgrade",
  modification: "Modification",
};

/** More screens is an upgrade, fewer a downgrade; the same number with other changes is a modification. */
export function screenChangeKind(from: number, to: number): ScreenChangeKind {
  return to > from ? "upgrade" : to < from ? "downgrade" : "modification";
}

/** Returns an error message, or null when the type fits the category. */
export function checkLicenceType(category: Category, type: LicenceType | undefined): string | null {
  const allowed = TYPES_BY_CATEGORY[category];
  if (allowed.length === 0) return type ? `${category} licences have no type.` : null;
  if (!type) return "Choose the licence type.";
  return allowed.includes(type) ? null : `${type} is not a ${category.toLowerCase()} licence type.`;
}

/** "National distributor", "Community exhibitor", or the category itself when it has no types. */
export function licenceLabel(l: { category: Category; licenceType?: LicenceType }) {
  return l.licenceType ? `${l.licenceType} ${l.category.toLowerCase()}` : l.category;
}

/** The part of a licence number the system sets from the category and type, e.g. NFVCB/DST-NAT/ or NFVCB/VWC/ */
export function licenceCodePrefix(category: Category, type: LicenceType | undefined) {
  const code = CATEGORY_CODE[category] + (type ? `-${TYPE_CODE[type]}` : "");
  return `NFVCB/${code}/`;
}

/** e.g. NFVCB/DST-NAT/2026/ or NFVCB/VWC/2026/ */
export function licencePrefix(category: Category, type: LicenceType | undefined, year: number | string) {
  return `${licenceCodePrefix(category, type)}${year}/`;
}

/** The last part of a licence number: exactly six digits, entered by staff, e.g. 000417. */
export const SERIAL_DIGITS = 6;
const SERIAL_RE = new RegExp(`^\\d{${SERIAL_DIGITS}}$`);

/** Returns an error message, or null when the serial is valid. */
export function serialError(serial: string): string | null {
  const s = serial.trim();
  if (!s) return "Enter the licence serial number.";
  return SERIAL_RE.test(s) ? null : `The serial number must be exactly ${SERIAL_DIGITS} digits, e.g. 000417.`;
}

/**
 * The year in a licence number. It defaults to the year of issue and can be changed
 * for a back-dated licence, but never to a year still to come.
 */
export const FIRST_LICENCE_YEAR = 1990;

/** Returns an error message, or null when the year is valid. */
export function licenceYearError(year: string | number, now = Date.now()): string | null {
  const s = String(year).trim();
  const latest = new Date(now).getFullYear();
  if (!/^\d{4}$/.test(s)) return "Enter the year as four digits, e.g. 2025.";
  const y = Number(s);
  if (y > latest) return `The year cannot be later than ${latest}.`;
  if (y < FIRST_LICENCE_YEAR) return `The year cannot be earlier than ${FIRST_LICENCE_YEAR}.`;
  return null;
}

/** A whole licence number, e.g. NFVCB/DST-NAT/2026/000417 or NFVCB/SUB/2025/000004. */
const LICENCE_NO_RE = new RegExp(`^NFVCB/[A-Z]{3}(-[A-Z]{3})?/\\d{4}/\\d{${SERIAL_DIGITS}}$`);

/** The year and serial of a well-formed licence number, or null for any other format. */
export function splitLicenceNo(no: string | undefined): { year: string; serial: string } | null {
  if (!no || !LICENCE_NO_RE.test(no)) return null;
  const parts = no.split("/");
  return { year: parts[2], serial: parts[3] };
}

export const normalizeLicenceNo = (no: string) => no.trim().toUpperCase();

/** Returns an error message, or null when the licence number is well formed. */
export function licenceNoError(no: string): string | null {
  const s = normalizeLicenceNo(no);
  if (!s) return "Enter the licence number.";
  return LICENCE_NO_RE.test(s)
    ? null
    : `Use the form NFVCB/CODE/YEAR/${"0".repeat(SERIAL_DIGITS)}, e.g. NFVCB/SUB/2025/000004.`;
}

/** How a licence number is shown; some licences have none recorded yet. */
export const showLicenceNo = (no: string | undefined) => no ?? "No licence number";

type RoleHolder = { role: "admin" | "staff" | "viewer"; superAdmin?: boolean; systemAdmin?: boolean } | null | undefined;

/**
 * The top level: can do everything a super admin can, and is the only one who can
 * make or remove super admins. System administrators are created from the CLI only.
 */
export function isSystemAdmin(u: RoleHolder) {
  return u?.role === "admin" && u.systemAdmin === true;
}

/**
 * Super admins (and system administrators) can change a licence number once it is
 * recorded, create accounts and see the audit trail.
 */
export function isSuperAdmin(u: RoleHolder) {
  return u?.role === "admin" && (u.superAdmin === true || u.systemAdmin === true);
}

/**
 * Read-only access, e.g. for the Executive Director: the dashboard and the register, and nothing
 * that changes a record. Access lasts 24 hours at a time; an administrator grants more.
 */
export function isViewer(u: RoleHolder) {
  return u?.role === "viewer";
}

/** How a user's access level is named in the app. */
export function roleLabel(u: RoleHolder) {
  if (!u) return "";
  if (isViewer(u)) return "Viewer (read-only)";
  if (isSystemAdmin(u)) return "System administrator";
  if (isSuperAdmin(u)) return "Super admin";
  return u.role === "admin" ? "Administrator" : "Staff";
}

export const STATES_BY_ZONE: Record<Zone, readonly string[]> = {
  FCT: ["FCT Abuja"],
  "North Central": ["Benue", "Kogi", "Kwara", "Nasarawa", "Niger", "Plateau"],
  "North East": ["Adamawa", "Bauchi", "Borno", "Gombe", "Taraba", "Yobe"],
  "North West": [
    "Jigawa",
    "Kaduna",
    "Kano",
    "Katsina",
    "Kebbi",
    "Sokoto",
    "Zamfara",
  ],
  "South East": ["Abia", "Anambra", "Ebonyi", "Enugu", "Imo"],
  "South South": [
    "Akwa Ibom",
    "Bayelsa",
    "Cross River",
    "Delta",
    "Edo",
    "Rivers",
  ],
  "South West": ["Ekiti", "Lagos", "Ogun", "Ondo", "Osun", "Oyo"],
};

export function zoneOfState(state: string): Zone | undefined {
  return ZONES.find((z) => STATES_BY_ZONE[z].includes(state));
}

export const BANDS = [
  "valid",
  "due90",
  "due60",
  "due30",
  "expired",
  "pending",
] as const;
export type Band = (typeof BANDS)[number];

export const BAND_LABEL: Record<Band, string> = {
  valid: "Valid",
  due90: "Due in 90 days",
  due60: "Due in 60 days",
  due30: "Due in 30 days",
  expired: "Expired",
  pending: "Pending approval",
};

export const DAY_MS = 86_400_000;
export const LICENCE_TERM_MS = 365 * DAY_MS;

export function daysLeft(expiresAt: number, now: number) {
  return Math.ceil((expiresAt - now) / DAY_MS);
}

export type LicenceStatus = "active" | "pending" | "revoked";

/** Expiry band of a licence. Revoked licences sit outside the health bands. */
export function bandOf(
  l: { status: LicenceStatus; expiresAt: number },
  now: number,
): Band | null {
  if (l.status === "revoked") return null;
  if (l.status === "pending") return "pending";
  const d = daysLeft(l.expiresAt, now);
  if (d < 0) return "expired";
  if (d <= 30) return "due30";
  if (d <= 60) return "due60";
  if (d <= 90) return "due90";
  return "valid";
}
