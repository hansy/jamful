/**
 * Client-side username and email checks, so the UI can validate before calling
 * the API. The server stays authoritative (reserved, on hold, taken).
 */
import { USERNAME_MAX_LENGTH, USERNAME_MIN_LENGTH, USERNAME_PATTERN } from "@jamful/shared";

/** Trim, drop a leading `@`, lowercase. */
export function normalizeUsernameInput(raw: string): string {
  return raw.trim().replace(/^@+/, "").toLowerCase();
}

export type UsernameProblem = "empty" | "too_short" | "too_long" | "invalid_characters" | "hyphen_at_end";

export type UsernameValidation =
  | { ok: true; username: string }
  | { ok: false; reason: UsernameProblem };

/** Validate a typed username. Returns the normalized form. */
export function validateUsername(raw: string): UsernameValidation {
  const name = normalizeUsernameInput(raw);
  if (!name) return { ok: false, reason: "empty" };
  if (/[^a-z0-9-]/.test(name)) return { ok: false, reason: "invalid_characters" };
  if (name.length > USERNAME_MAX_LENGTH) return { ok: false, reason: "too_long" };
  if (name.startsWith("-") || name.endsWith("-")) return { ok: false, reason: "hyphen_at_end" };
  if (name.length < USERNAME_MIN_LENGTH) return { ok: false, reason: "too_short" };
  return USERNAME_PATTERN.test(name) ? { ok: true, username: name } : { ok: false, reason: "invalid_characters" };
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
