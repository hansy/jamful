/**
 * Saved games ("likes" in code): record shape and validation.
 * Pure functions only; storage lives in the extension.
 */
import { matchByLongestPath, normalizeGameUrl } from "./url";

export const LIKE_TITLE_MAX_LENGTH = 120;
export const LIKE_TAG_MAX_LENGTH = 32;
export const LIKE_MAX_TAGS = 20;

export type LikeRecord = {
  /** Random local id (UUID). Never sent anywhere. */
  id: string;
  /** Normalized game URL: lowercase origin + path, no query/hash/trailing slash. */
  url: string;
  /** Lowercase origin of `url`. */
  origin: string;
  title: string;
  /** Favicon URL (http(s) or data:), if any. */
  iconUrl: string | null;
  /** Key of this browser's own picture of it in IndexedDB, or null when there is none. */
  coverId: string | null;
  /** Cover file name under the website's `/covers/`, for a game Jamful knows. */
  cover: string | null;
  /** Empty for a game Jamful doesn't know. */
  genres: string[];
  likedAt: number;
  lastPlayedAt: number | null;
  playCount: number;
  totalPlayMs: number;
  pinned: boolean;
  tags: string[];
  /** When it was put on the profile with the star, or null. Always null signed out. */
  curatedAt: number | null;
  /** The account last signed in here has it too. For the background; the UI does not need it. */
  inAccount: boolean;
};

/** Fields the UI may edit through `updateLike`. */
export type LikePatch = Partial<Pick<LikeRecord, "title" | "tags" | "pinned">>;

function isFiniteNumber(v: unknown): v is number {
  return typeof v === "number" && Number.isFinite(v);
}

function cleanText(raw: string, max: number): string {
  // Strip control characters and collapse whitespace.
  // eslint-disable-next-line no-control-regex
  return raw.replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

export function cleanTitle(raw: unknown, fallback: string): string {
  const t = typeof raw === "string" ? cleanText(raw, LIKE_TITLE_MAX_LENGTH) : "";
  return t || fallback;
}

export function cleanTags(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  const seen = new Set<string>();
  for (const t of raw) {
    if (typeof t !== "string") continue;
    const tag = cleanText(t, LIKE_TAG_MAX_LENGTH).toLowerCase();
    if (!tag || seen.has(tag)) continue;
    seen.add(tag);
    out.push(tag);
    if (out.length >= LIKE_MAX_TAGS) break;
  }
  return out;
}

/** Longest http(s) icon URL kept. */
export const ICON_URL_MAX_LENGTH = 4096;
/** Longest `data:image/*` icon kept (favicons are small; this bounds storage use per like). */
export const ICON_DATA_URL_MAX_LENGTH = 32 * 1024;

/**
 * Keep an icon URL only if it is http(s) or an image data URL. Data URLs may
 * have parameters or not (`data:image/png;base64,...`, `data:image/svg+xml,<svg...>`,
 * `data:image/svg+xml;charset=utf-8,...`). Non-image data URLs are rejected.
 */
export function cleanIconUrl(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const v = raw.trim();
  if (!v) return null;
  if (/^https?:\/\//i.test(v)) return v.length <= ICON_URL_MAX_LENGTH ? v : null;
  if (/^data:image\/[a-z0-9][a-z0-9.+-]*(;[^,]*)?,/i.test(v)) {
    return v.length <= ICON_DATA_URL_MAX_LENGTH ? v : null;
  }
  return null;
}

/** A file name, and nothing that could lead elsewhere. */
export function cleanCover(raw: unknown): string | null {
  return typeof raw === "string" && /^[\w-]+\.\w+$/.test(raw) ? raw : null;
}

export function cleanGenres(raw: unknown): string[] {
  return Array.isArray(raw) ? raw.filter((genre): genre is string => typeof genre === "string" && genre !== "") : [];
}

/** Fallback display title for a URL: the hostname without `www.`. */
export function titleFromUrl(url: string): string {
  const n = normalizeGameUrl(url);
  return n ? n.hostname.replace(/^www\./, "") : url;
}

/** Validate an unknown value into a LikeRecord, or null if it is unusable. */
export function coerceLikeRecord(raw: unknown): LikeRecord | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  if (typeof v.id !== "string" || !v.id) return null;
  const n = normalizeGameUrl(typeof v.url === "string" ? v.url : null);
  if (!n) return null;
  return {
    id: v.id,
    url: n.url,
    origin: n.origin,
    title: cleanTitle(v.title, titleFromUrl(n.url)),
    iconUrl: cleanIconUrl(v.iconUrl),
    coverId: typeof v.coverId === "string" && v.coverId ? v.coverId : null,
    cover: cleanCover(v.cover),
    genres: cleanGenres(v.genres),
    likedAt: isFiniteNumber(v.likedAt) ? v.likedAt : 0,
    lastPlayedAt: isFiniteNumber(v.lastPlayedAt) ? v.lastPlayedAt : null,
    playCount: isFiniteNumber(v.playCount) && v.playCount > 0 ? Math.floor(v.playCount) : 0,
    totalPlayMs: isFiniteNumber(v.totalPlayMs) && v.totalPlayMs > 0 ? v.totalPlayMs : 0,
    pinned: v.pinned === true,
    tags: cleanTags(v.tags),
    curatedAt: isFiniteNumber(v.curatedAt) ? v.curatedAt : null,
    inAccount: v.inAccount === true,
  };
}

/** Apply a UI patch, sanitizing every field. */
export function applyLikePatch(record: LikeRecord, patch: LikePatch): LikeRecord {
  const next = { ...record };
  if (patch.title !== undefined) next.title = cleanTitle(patch.title, titleFromUrl(record.url));
  if (patch.tags !== undefined) next.tags = cleanTags(patch.tags);
  if (patch.pinned !== undefined) next.pinned = patch.pinned === true;
  return next;
}

/** The like that a page URL belongs to (same origin, path under the like; longest path wins). */
export function matchLike<T extends Pick<LikeRecord, "url">>(pageUrl: string, likes: readonly T[]): T | null {
  const page = normalizeGameUrl(pageUrl);
  return page && matchByLongestPath(page, likes);
}

export type LikeSortKey = "recently_played" | "most_played" | "recently_liked" | "title";

/** Sort helper for the library. Pinned likes always come first. */
export function sortLikes(likes: readonly LikeRecord[], key: LikeSortKey): LikeRecord[] {
  const byTitle = new Intl.Collator(undefined, { sensitivity: "base" });
  const byKey = (a: LikeRecord, b: LikeRecord): number => {
    switch (key) {
      case "recently_played":
        return (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0) || b.likedAt - a.likedAt;
      case "most_played":
        return b.totalPlayMs - a.totalPlayMs || b.playCount - a.playCount || b.likedAt - a.likedAt;
      case "recently_liked":
        return b.likedAt - a.likedAt;
      case "title":
        return byTitle.compare(a.title, b.title);
    }
  };
  return [...likes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || byKey(a, b));
}
