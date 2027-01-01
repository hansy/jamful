/**
 * URL normalization and matching for liked games.
 *
 * A liked game is identified by its normalized URL: lowercase origin + path,
 * with no query string, no hash and no trailing slash (the root path is "").
 * The same normalization is applied before a URL is sent to the server as presence.
 */

/** Maximum normalized URL length accepted by the server for presence. */
export const MAX_GAME_URL_LENGTH = 512;

export type NormalizedGameUrl = {
  /** `${origin}${path}`, e.g. `https://example.com/play` or `https://example.com`. */
  url: string;
  /** Lowercase origin, e.g. `https://example.com` (includes a non-default port). */
  origin: string;
  /** Path without trailing slash; `""` for the root. */
  path: string;
  protocol: "http:" | "https:";
  /** Hostname without port. */
  hostname: string;
};

const BLOCKED_HOSTS = new Set([
  // Extensions cannot read or capture these pages, so they cannot be liked usefully.
  "chromewebstore.google.com",
  "addons.mozilla.org",
  "microsoftedge.microsoft.com",
]);

function stripTrailingSlashes(path: string): string {
  return path.replace(/\/+$/, "");
}

/**
 * Parse and normalize a web page URL. Returns null for anything that is not a
 * plain http(s) page (extension pages, `chrome://`, `about:`, `file:`, data URLs...).
 */
export function normalizeGameUrl(raw: string | null | undefined): NormalizedGameUrl | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  let u: URL;
  try {
    u = new URL(trimmed);
  } catch {
    return null;
  }
  if (u.protocol !== "http:" && u.protocol !== "https:") return null;
  if (!u.hostname) return null;
  if (u.username || u.password) return null;
  const origin = u.origin.toLowerCase();
  const path = stripTrailingSlashes(u.pathname || "");
  return {
    url: `${origin}${path}`,
    origin,
    path,
    protocol: u.protocol,
    hostname: u.hostname.toLowerCase(),
  };
}

/** True when the page is something Jamful can like (a regular http(s) page). */
export function isLikeableUrl(raw: string | null | undefined): boolean {
  const n = normalizeGameUrl(raw);
  if (!n) return false;
  if (BLOCKED_HOSTS.has(n.hostname)) return false;
  if (n.hostname === "chrome.google.com" && n.path.startsWith("/webstore")) return false;
  return true;
}

/**
 * Normalize a URL for presence: origin + path, no query or hash, max 512 chars.
 * Returns null when the URL cannot be shared (not http(s), or too long).
 */
export function presenceUrl(raw: string | null | undefined): string | null {
  const n = normalizeGameUrl(raw);
  if (!n) return null;
  if (n.url.length > MAX_GAME_URL_LENGTH) return null;
  return n.url;
}

/**
 * True when `pageUrl` falls under `likeUrl`: same origin, and the page path
 * equals the like's path or is below it (segment-boundary safe).
 */
export function urlIsUnder(pageUrl: string, likeUrl: string): boolean {
  const page = normalizeGameUrl(pageUrl);
  const like = normalizeGameUrl(likeUrl);
  if (!page || !like) return false;
  if (page.origin !== like.origin) return false;
  if (like.path === "") return true;
  return page.path === like.path || page.path.startsWith(`${like.path}/`);
}

/**
 * The entry whose address best matches the page: the same, or above it. The
 * longest wins. Entries must already be normalized: there can be thousands, so
 * nothing is parsed per entry.
 */
export function matchByLongestPath<T extends { url: string }>(page: NormalizedGameUrl, entries: readonly T[]): T | null {
  let best: T | null = null;
  for (const entry of entries) {
    if (best && entry.url.length <= best.url.length) continue;
    if (page.url === entry.url || page.url.startsWith(`${entry.url}/`)) best = entry;
  }
  return best;
}

const PRIVATE_SUFFIXES = [
  ".local",
  ".localhost",
  ".test",
  ".internal",
  ".lan",
  ".home",
  ".home.arpa",
  ".invalid",
  ".example",
  ".onion",
];

/**
 * True when a game URL may be sent: https, at most 512 characters,
 * on a public internet name. Local and private addresses never leave the browser.
 */
export function isReportableUrl(url: string): boolean {
  const n = normalizeGameUrl(url);
  if (!n || n.protocol !== "https:" || n.url.length > MAX_GAME_URL_LENGTH) return false;
  const host = n.hostname.replace(/\.$/, "");
  if (!host || host === "localhost") return false;
  // IPv6 literals keep their brackets in `hostname`; the URL parser turns every numeric IPv4 form into dotted decimal.
  if (host.startsWith("[") || host.includes(":")) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false;
  if (!host.includes(".")) return false;
  const dotted = `.${host}`;
  return !PRIVATE_SUFFIXES.some((s) => dotted.endsWith(s));
}
