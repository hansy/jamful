/**
 * Local likes: record shape, validation, export/import format and merge rules.
 * Pure functions only; storage lives in the extension.
 */
import { matchByLongestPath, normalizeGameUrl } from "./url";

export const LIKE_TITLE_MAX_LENGTH = 120;
export const LIKE_TAG_MAX_LENGTH = 32;
export const LIKE_MAX_TAGS = 20;
/** Covers embedded in an export are capped to keep files and messages small. */
export const COVER_DATA_URL_MAX_LENGTH = 1_000_000;

export type LikeRecord = {
  /** Random local id (UUID). Never sent anywhere. */
  id: string;
  /** Normalized game URL: lowercase origin + path, no query/hash/trailing slash. */
  url: string;
  /** Lowercase origin of `url`. */
  origin: string;
  title: string;
  /** Favicon or registry icon URL (http(s) or data:), if any. */
  iconUrl: string | null;
  /** Key of the cover image in IndexedDB, or null when there is no cover. */
  coverId: string | null;
  likedAt: number;
  lastPlayedAt: number | null;
  playCount: number;
  totalPlayMs: number;
  pinned: boolean;
  tags: string[];
  /** Bundled registry game id when the like matched the registry. */
  registryGameId: string | null;
  /** Share presence with friends while playing this game. Default true. */
  sharePresence: boolean;
  /** True while the optional host permission for this origin is granted. */
  trackingEnabled: boolean;
};

/** Fields the UI may edit through `updateLike`. */
export type LikePatch = Partial<Pick<LikeRecord, "title" | "tags" | "pinned" | "sharePresence">>;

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
    likedAt: isFiniteNumber(v.likedAt) ? v.likedAt : 0,
    lastPlayedAt: isFiniteNumber(v.lastPlayedAt) ? v.lastPlayedAt : null,
    playCount: isFiniteNumber(v.playCount) && v.playCount > 0 ? Math.floor(v.playCount) : 0,
    totalPlayMs: isFiniteNumber(v.totalPlayMs) && v.totalPlayMs > 0 ? v.totalPlayMs : 0,
    pinned: v.pinned === true,
    tags: cleanTags(v.tags),
    registryGameId: typeof v.registryGameId === "string" && v.registryGameId ? v.registryGameId : null,
    sharePresence: v.sharePresence !== false,
    trackingEnabled: v.trackingEnabled === true,
  };
}

/** Apply a UI patch, sanitizing every field. */
export function applyLikePatch(record: LikeRecord, patch: LikePatch): LikeRecord {
  const next = { ...record };
  if (patch.title !== undefined) next.title = cleanTitle(patch.title, titleFromUrl(record.url));
  if (patch.tags !== undefined) next.tags = cleanTags(patch.tags);
  if (patch.pinned !== undefined) next.pinned = patch.pinned === true;
  if (patch.sharePresence !== undefined) next.sharePresence = patch.sharePresence === true;
  return next;
}

/** The like that a page URL belongs to (same origin, path under the like; longest path wins). */
export function matchLike<T extends Pick<LikeRecord, "url">>(pageUrl: string, likes: readonly T[]): T | null {
  return matchByLongestPath(pageUrl, likes, (l) => l.url);
}

/** Like matching restricted to likes with tracking enabled (what play detection uses). */
export function matchTrackedLike<T extends Pick<LikeRecord, "url" | "trackingEnabled">>(
  pageUrl: string,
  likes: readonly T[],
): T | null {
  return matchLike(
    pageUrl,
    likes.filter((l) => l.trackingEnabled),
  );
}

export type LikeSortKey = "recently_played" | "most_played" | "recently_liked" | "title";

/** Sort helper for the library. Pinned likes always come first. */
export function sortLikes(likes: readonly LikeRecord[], key: LikeSortKey): LikeRecord[] {
  const byKey = (a: LikeRecord, b: LikeRecord): number => {
    switch (key) {
      case "recently_played":
        return (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0) || b.likedAt - a.likedAt;
      case "most_played":
        return b.totalPlayMs - a.totalPlayMs || b.playCount - a.playCount || b.likedAt - a.likedAt;
      case "recently_liked":
        return b.likedAt - a.likedAt;
      case "title":
        return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
    }
  };
  return [...likes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || byKey(a, b));
}

// ---------------------------------------------------------------------------
// Export / import
// ---------------------------------------------------------------------------

export const LIKES_EXPORT_FORMAT = "jamful-likes";
export const LIKES_EXPORT_VERSION = 1;

export type ExportedLike = {
  url: string;
  title: string;
  icon_url: string | null;
  liked_at: number;
  last_played_at: number | null;
  play_count: number;
  total_play_ms: number;
  pinned: boolean;
  tags: string[];
  registry_game_id: string | null;
  share_presence: boolean;
  /** JPEG/PNG/WebP data URL of the cover, when exported with covers. */
  cover: string | null;
};

export type LikesExportFile = {
  format: typeof LIKES_EXPORT_FORMAT;
  version: typeof LIKES_EXPORT_VERSION;
  exported_at: number;
  likes: ExportedLike[];
};

export function toExportedLike(record: LikeRecord, coverDataUrl: string | null): ExportedLike {
  return {
    url: record.url,
    title: record.title,
    icon_url: record.iconUrl,
    liked_at: record.likedAt,
    last_played_at: record.lastPlayedAt,
    play_count: record.playCount,
    total_play_ms: Math.round(record.totalPlayMs),
    pinned: record.pinned,
    tags: record.tags,
    registry_game_id: record.registryGameId,
    share_presence: record.sharePresence,
    cover: coverDataUrl,
  };
}

export function buildLikesExport(
  items: ReadonlyArray<{ record: LikeRecord; coverDataUrl: string | null }>,
  now: number,
): LikesExportFile {
  return {
    format: LIKES_EXPORT_FORMAT,
    version: LIKES_EXPORT_VERSION,
    exported_at: now,
    likes: items.map(({ record, coverDataUrl }) => toExportedLike(record, coverDataUrl)),
  };
}

export function isValidCoverDataUrl(v: unknown): v is string {
  return (
    typeof v === "string" &&
    v.length <= COVER_DATA_URL_MAX_LENGTH &&
    /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(v)
  );
}

export type ParsedImport = {
  likes: ExportedLike[];
  /** Entries that were dropped because they were invalid. */
  invalid: number;
};

export class LikesImportError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "LikesImportError";
  }
}

/** Parse and validate an export file. Throws LikesImportError when the file is not a Jamful export. */
export function parseLikesExport(json: string): ParsedImport {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    throw new LikesImportError("This file is not valid JSON.");
  }
  if (!data || typeof data !== "object") throw new LikesImportError("This is not a Jamful likes export.");
  const file = data as Record<string, unknown>;
  if (file.format !== LIKES_EXPORT_FORMAT || !Array.isArray(file.likes)) {
    throw new LikesImportError("This is not a Jamful likes export.");
  }
  if (typeof file.version !== "number" || file.version > LIKES_EXPORT_VERSION) {
    throw new LikesImportError("This export was made by a newer version of Jamful.");
  }
  const likes: ExportedLike[] = [];
  let invalid = 0;
  const seen = new Set<string>();
  for (const raw of file.likes) {
    if (!raw || typeof raw !== "object") {
      invalid++;
      continue;
    }
    const v = raw as Record<string, unknown>;
    const n = normalizeGameUrl(typeof v.url === "string" ? v.url : null);
    if (!n || seen.has(n.url)) {
      invalid++;
      continue;
    }
    seen.add(n.url);
    likes.push({
      url: n.url,
      title: cleanTitle(v.title, titleFromUrl(n.url)),
      icon_url: cleanIconUrl(v.icon_url),
      liked_at: isFiniteNumber(v.liked_at) ? v.liked_at : Date.now(),
      last_played_at: isFiniteNumber(v.last_played_at) ? v.last_played_at : null,
      play_count: isFiniteNumber(v.play_count) && v.play_count > 0 ? Math.floor(v.play_count) : 0,
      total_play_ms: isFiniteNumber(v.total_play_ms) && v.total_play_ms > 0 ? v.total_play_ms : 0,
      pinned: v.pinned === true,
      tags: cleanTags(v.tags),
      registry_game_id:
        typeof v.registry_game_id === "string" && v.registry_game_id ? v.registry_game_id : null,
      share_presence: v.share_presence !== false,
      cover: isValidCoverDataUrl(v.cover) ? v.cover : null,
    });
  }
  return { likes, invalid };
}

export type MergeResult = {
  /** The full new list of records. */
  records: LikeRecord[];
  /** Records created by the import, paired with the cover to store. */
  added: Array<{ record: LikeRecord; cover: string | null }>;
  /** Number of imported entries merged into an existing like with the same URL. */
  merged: number;
};

/**
 * Merge imported likes into existing records. Existing likes with the same URL
 * keep their id, cover and settings; play stats take the larger value, tags are
 * unioned and `likedAt` keeps the earliest date. New likes start with tracking
 * disabled (the permission must be granted on this browser).
 */
export function mergeImportedLikes(
  existing: readonly LikeRecord[],
  imported: readonly ExportedLike[],
  newId: () => string,
): MergeResult {
  const byUrl = new Map<string, LikeRecord>(existing.map((r) => [r.url, { ...r }]));
  const added: MergeResult["added"] = [];
  let merged = 0;
  for (const imp of imported) {
    const cur = byUrl.get(imp.url);
    if (cur) {
      merged++;
      cur.likedAt = Math.min(cur.likedAt || imp.liked_at, imp.liked_at);
      cur.lastPlayedAt =
        cur.lastPlayedAt == null
          ? imp.last_played_at
          : imp.last_played_at == null
            ? cur.lastPlayedAt
            : Math.max(cur.lastPlayedAt, imp.last_played_at);
      cur.playCount = Math.max(cur.playCount, imp.play_count);
      cur.totalPlayMs = Math.max(cur.totalPlayMs, imp.total_play_ms);
      cur.pinned = cur.pinned || imp.pinned;
      cur.tags = cleanTags([...cur.tags, ...imp.tags]);
      cur.iconUrl = cur.iconUrl ?? imp.icon_url;
      cur.registryGameId = cur.registryGameId ?? imp.registry_game_id;
      continue;
    }
    const n = normalizeGameUrl(imp.url)!;
    const id = newId();
    const record: LikeRecord = {
      id,
      url: n.url,
      origin: n.origin,
      title: imp.title,
      iconUrl: imp.icon_url,
      coverId: imp.cover ? id : null,
      likedAt: imp.liked_at,
      lastPlayedAt: imp.last_played_at,
      playCount: imp.play_count,
      totalPlayMs: imp.total_play_ms,
      pinned: imp.pinned,
      tags: imp.tags,
      registryGameId: imp.registry_game_id,
      sharePresence: imp.share_presence,
      trackingEnabled: false,
    };
    byUrl.set(record.url, record);
    added.push({ record, cover: imp.cover });
  }
  return { records: [...byUrl.values()], added, merged };
}
