import type { PresenceHeartbeatRequest } from "@jamful/shared";
import { ApiError } from "./http";
import type { PresenceGame } from "./types";

export const MAX_GAME_URL_LENGTH = 512;
export const MAX_TITLE_LENGTH = 120;
export const MAX_JOIN_URL_LENGTH = 1024;

const INSECURE_LOCAL_HOSTS = new Set(["localhost", "127.0.0.1"]);

/**
 * Origin + path only: lowercase scheme and host (the URL parser does this),
 * default port dropped, no credentials, query, hash or trailing slash.
 * Path case is preserved because paths are case-sensitive on many hosts.
 * Returns null when the URL is not acceptable.
 */
export function normalizeGameUrl(
  raw: string,
  options: { allowInsecureLocal: boolean },
): string | null {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch {
    return null;
  }
  if (url.protocol === "http:") {
    if (!options.allowInsecureLocal || !INSECURE_LOCAL_HOSTS.has(url.hostname)) return null;
  } else if (url.protocol !== "https:") {
    return null;
  }
  if (!url.hostname) return null;
  const path = url.pathname.replace(/\/+$/, "");
  const normalized = `${url.origin.toLowerCase()}${path}`;
  if (normalized.length > MAX_GAME_URL_LENGTH) return null;
  return normalized;
}

/** Strips control characters, collapses whitespace, caps at 120 chars. */
export function sanitizeTitle(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.replace(/\p{Cc}/gu, " ").replace(/\s+/g, " ").trim();
  if (!cleaned) return null;
  return Array.from(cleaned).slice(0, MAX_TITLE_LENGTH).join("").trim() || null;
}

/** Keeps `join_url` only if it parses, is same-origin with the game URL and fits 1024 chars. */
export function sanitizeJoinUrl(raw: unknown, gameUrl: string): string | null {
  if (typeof raw !== "string" || !raw.trim() || raw.length > MAX_JOIN_URL_LENGTH) return null;
  try {
    const join = new URL(raw.trim());
    if (join.origin !== new URL(gameUrl).origin) return null;
    const href = join.href;
    return href.length <= MAX_JOIN_URL_LENGTH ? href : null;
  } catch {
    return null;
  }
}

export function parseHeartbeat(
  body: Record<string, unknown>,
  allowInsecureLocal: boolean,
): PresenceGame {
  const input = body as Partial<PresenceHeartbeatRequest>;
  if (typeof input.url !== "string" || !input.url || input.url.length > 4096) {
    throw new ApiError("invalid_request", "url is required.");
  }
  const url = normalizeGameUrl(input.url, { allowInsecureLocal });
  if (!url) {
    throw new ApiError("invalid_request", "url must be an https:// game page.");
  }
  return {
    url,
    title: sanitizeTitle(input.title),
    join_url: sanitizeJoinUrl(input.join_url, url),
  };
}
