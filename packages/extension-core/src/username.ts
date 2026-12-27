/**
 * Client-side username and email checks, so the UI can validate before calling
 * the API. The server stays authoritative (reserved variants, holds, taken).
 */
import {
  CUSTOM_USERNAME_PATTERN,
  GENERATED_USERNAME_PATTERN,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
} from "@jamful/shared";

/** Exact reserved names from the spec. Close variants are rejected by the server. */
export const RESERVED_USERNAMES: readonly string[] = [
  "jamful",
  "admin",
  "support",
  "official",
  "mod",
  "moderator",
  "staff",
  "help",
  "system",
  "root",
  "null",
  "undefined",
  "me",
  "you",
  "everyone",
  "here",
];

/** Trim, drop a leading `@`, lowercase. */
export function normalizeUsernameInput(raw: string): string {
  return raw.trim().replace(/^@+/, "").toLowerCase();
}

export type UsernameProblem = "empty" | "too_short" | "too_long" | "invalid_characters" | "reserved";

export type UsernameValidation =
  | { ok: true; username: string }
  | { ok: false; reason: UsernameProblem };

/** Validate a custom username the user wants to claim. */
export function validateCustomUsername(raw: string): UsernameValidation {
  const name = normalizeUsernameInput(raw);
  if (!name) return { ok: false, reason: "empty" };
  if (name.length < USERNAME_MIN_LENGTH) return { ok: false, reason: "too_short" };
  if (name.length > USERNAME_MAX_LENGTH) return { ok: false, reason: "too_long" };
  if (!CUSTOM_USERNAME_PATTERN.test(name)) return { ok: false, reason: "invalid_characters" };
  if (RESERVED_USERNAMES.includes(name)) return { ok: false, reason: "reserved" };
  return { ok: true, username: name };
}

export function isGeneratedUsername(raw: string): boolean {
  return GENERATED_USERNAME_PATTERN.test(normalizeUsernameInput(raw));
}

/**
 * Validate a username typed to send a friend request: either a custom or a
 * generated username. Returns the normalized form.
 */
export function validateLookupUsername(raw: string): UsernameValidation {
  const name = normalizeUsernameInput(raw);
  if (!name) return { ok: false, reason: "empty" };
  if (GENERATED_USERNAME_PATTERN.test(name)) return { ok: true, username: name };
  if (name.length < USERNAME_MIN_LENGTH) return { ok: false, reason: "too_short" };
  // Generated names are longer than custom ones; anything that is neither is invalid.
  if (name.length > USERNAME_MAX_LENGTH && !name.includes("-")) return { ok: false, reason: "too_long" };
  if (!CUSTOM_USERNAME_PATTERN.test(name)) return { ok: false, reason: "invalid_characters" };
  return { ok: true, username: name };
}

/** Same normalization as the server: trim + lowercase. */
export function normalizeEmail(raw: string): string {
  return raw.trim().toLowerCase();
}

/** Loose syntax check; the server is authoritative (`email_invalid`). */
export function isPlausibleEmail(raw: string): boolean {
  const e = normalizeEmail(raw);
  return e.length <= 254 && /^[^\s@]+@[^\s@.]+(\.[^\s@.]+)+$/.test(e);
}

/** 6-digit email codes. Accepts input with spaces, e.g. `123 456`. */
export function normalizeEmailCode(raw: string): string | null {
  const digits = raw.replace(/\s+/g, "");
  return /^\d{6}$/.test(digits) ? digits : null;
}
