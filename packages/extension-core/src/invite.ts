/**
 * Parsing for "paste an invite link or code". Pure; the background validates the
 * code again before it reaches the API.
 */

/** Shape of an invite code (the same check the website messages use). */
export const INVITE_CODE_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

const MAX_INPUT_LENGTH = 2048;

export function isInviteCode(value: unknown): value is string {
  return typeof value === "string" && INVITE_CODE_PATTERN.test(value);
}

/**
 * Extract an invite code from pasted text: a bare code, or a link whose path is
 * `/add/<code>` on any origin (trailing slash, query and hash are ignored; the
 * scheme may be missing). Returns null when nothing usable is found.
 */
export function parseInviteInput(text: string): string | null {
  if (typeof text !== "string") return null;
  const trimmed = text.trim().replace(/^[<"'(]+|[>"')]+$/g, "");
  if (!trimmed || trimmed.length > MAX_INPUT_LENGTH) return null;
  if (isInviteCode(trimmed)) return trimmed;

  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  let url: URL;
  try {
    url = new URL(withScheme);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") return null;
  if (!url.hostname.includes(".") && url.hostname !== "localhost" && !url.hostname.endsWith(".localhost")) return null;

  const segments = url.pathname.split("/").filter(Boolean);
  if (segments.length !== 2 || segments[0]!.toLowerCase() !== "add") return null;
  let code: string;
  try {
    code = decodeURIComponent(segments[1]!);
  } catch {
    return null;
  }
  return isInviteCode(code) ? code : null;
}
