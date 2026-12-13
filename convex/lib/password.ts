// Unambiguous characters only (no 0/O, 1/l/I), so a password read aloud or
// copied from paper is typed correctly.
const ALPHABET = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export const TEMP_PASSWORD_TTL_MS = 24 * 60 * 60 * 1000;
/** How long a viewer's access lasts each time it is granted. */
export const VIEWER_ACCESS_TTL_MS = 24 * 60 * 60 * 1000;
export const MIN_PASSWORD_LENGTH = 10;

/** 12 random characters in three groups, e.g. "kq7M-2xPd-9tRw". */
export function generateTempPassword() {
  const bytes = new Uint32Array(12);
  crypto.getRandomValues(bytes);
  const chars = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]);
  return [chars.slice(0, 4), chars.slice(4, 8), chars.slice(8)].map((g) => g.join("")).join("-");
}

const PASSWORD_ERRORS: Record<string, string> = {
  PASSWORD_TOO_SHORT: `Use at least ${MIN_PASSWORD_LENGTH} characters.`,
  PASSWORD_TOO_LONG: "That password is too long.",
  PASSWORD_TOO_COMMON: "That password is too common. Choose a less predictable one.",
  PASSWORD_HAS_SURROUNDING_WHITESPACE: "The password cannot start or end with a space.",
  INVALID_CREDENTIALS: "Your current password is not correct.",
  RATE_LIMITED: "Too many attempts. Wait a minute, then try again.",
};

export function passwordErrorText(code: string) {
  return PASSWORD_ERRORS[code] ?? "That password cannot be used.";
}
