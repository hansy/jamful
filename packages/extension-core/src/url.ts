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
 * Host permission match pattern for a page, e.g. `https://example.com/*`.
 * The port is deliberately omitted (Firefox does not accept ports in match
 * patterns, and Chrome patterns without a port match all ports).
 */
export function hostPermissionPattern(raw: string): string | null {
  const n = normalizeGameUrl(raw);
  if (!n) return null;
  const host = n.hostname.includes(":") && !n.hostname.startsWith("[") ? `[${n.hostname}]` : n.hostname;
  return `${n.protocol}//${host}/*`;
}

type ParsedPattern = { scheme: string; host: string; path: string };

function parseMatchPattern(pattern: string): ParsedPattern | null {
  if (pattern === "<all_urls>") return { scheme: "*", host: "*", path: "/*" };
  const m = /^(\*|https?|wss?|file|ftp):\/\/([^/]*)(\/.*)$/.exec(pattern);
  if (!m) return null;
  return { scheme: m[1]!, host: m[2]!.replace(/:\d+$|:\*$/, "").toLowerCase(), path: m[3]! };
}

function hostMatches(patternHost: string, host: string): boolean {
  if (patternHost === "*") return true;
  if (patternHost.startsWith("*.")) {
    const suffix = patternHost.slice(2);
    return host === suffix || host.endsWith(`.${suffix}`);
  }
  return patternHost === host;
}

/**
 * True when `url`'s host permission pattern is covered by one of the declared
 * manifest patterns (e.g. `https://*\/*`). Used to know whether tracking can be
 * requested for a page at all (plain `http://` sites cannot in production builds).
 */
export function isUrlCoveredByPatterns(raw: string, declared: readonly string[]): boolean {
  const n = normalizeGameUrl(raw);
  if (!n) return false;
  const scheme = n.protocol.slice(0, -1);
  return declared.some((p) => {
    const parsed = parseMatchPattern(p);
    if (!parsed) return false;
    const schemeOk =
      parsed.scheme === scheme || (parsed.scheme === "*" && (scheme === "http" || scheme === "https"));
    return schemeOk && hostMatches(parsed.host, n.hostname) && parsed.path === "/*";
  });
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
 * Find the entry whose URL best matches `pageUrl`: same origin and the page
 * path equal to or under the entry path. The longest path wins.
 */
export function matchByLongestPath<T>(
  pageUrl: string,
  entries: readonly T[],
  getUrl: (entry: T) => string,
): T | null {
  const page = normalizeGameUrl(pageUrl);
  if (!page) return null;
  let best: T | null = null;
  let bestLen = -1;
  for (const entry of entries) {
    const n = normalizeGameUrl(getUrl(entry));
    if (!n || n.origin !== page.origin) continue;
    const ok = n.path === "" || page.path === n.path || page.path.startsWith(`${n.path}/`);
    if (!ok) continue;
    if (n.path.length > bestLen) {
      bestLen = n.path.length;
      best = entry;
    }
  }
  return best;
}

/** Registry rows store URLs that may lack a scheme; this makes them comparable. */
export function normalizeRegistryUrl(raw: string): string | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const withScheme = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  return normalizeGameUrl(withScheme)?.url ?? null;
}

/** Longest-prefix registry match (same rule as likes). */
export function matchRegistryGame<G extends { url: string }>(
  pageUrl: string,
  games: readonly G[],
): G | null {
  return matchByLongestPath(pageUrl, games, (g) => normalizeRegistryUrl(g.url) ?? "");
}
