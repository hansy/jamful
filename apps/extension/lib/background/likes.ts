/**
 * Likes writer (background only). All mutations go through `withLikes` so the
 * play tracker, permission reconciliation and UI edits never overwrite each other.
 */
import { browser, type Browser } from "wxt/browser";
import {
  applyLikePatch,
  applyPlayCredit,
  cleanIconUrl,
  cleanTitle,
  hostPermissionPattern,
  isLikeableUrl,
  LikesImportError,
  matchLike,
  mergeImportedLikes,
  normalizeGameUrl,
  normalizeRegistryUrl,
  parseLikesExport,
  pickMetaImage,
  titleFromUrl,
  type LikePatch,
  type LikeRecord,
  type PlayCredit,
} from "@jamful/extension-core";
import { findRegistryGame } from "../bundled-games";
import { blobToDataUrl, dataUrlToBlob, deleteCover, downscaleToJpeg, getCoverBlob, putCover } from "../covers";
import type { ImportLikesResult, RemovedLike } from "../messages";
import { canTrackUrl, hasHostPermission, removeHostPatterns } from "../permissions";
import { STORAGE_KEYS } from "../storage-keys";
import { coerceStoredLikes, likesList, type StoredLikes } from "../state";
import { BgError, createQueue, getStored, setStored } from "./storage";
import { gameInTab } from "./tabs";
import { recordUsageLike, recordUsageUnlike } from "./usage";

const likesQueue = createQueue();

type LikeTabResult = { like: LikeRecord; created: boolean };

async function readStoredLikes(): Promise<StoredLikes> {
  return coerceStoredLikes(await getStored(STORAGE_KEYS.likes));
}

export async function readLikes(): Promise<LikeRecord[]> {
  return likesList(await readStoredLikes());
}

/** Run a read-modify-write on the likes map, serialized. Return null from `fn` to skip the write. */
function withLikes<T>(fn: (stored: StoredLikes) => Promise<{ next: StoredLikes | null; result: T }>): Promise<T> {
  return likesQueue(async () => {
    const stored = await readStoredLikes();
    const { next, result } = await fn(stored);
    if (next) await setStored({ [STORAGE_KEYS.likes]: next });
    return result;
  });
}

/** Needs `activeTab`, so it works only from the popup the user opened on the game. */
async function captureCover(tab: Browser.tabs.Tab, coverId: string): Promise<boolean> {
  try {
    const dataUrl = await browser.tabs.captureVisibleTab(tab.windowId, { format: "jpeg", quality: 85 });
    if (!dataUrl) return false;
    await putCover(coverId, await downscaleToJpeg(await dataUrlToBlob(dataUrl)));
    return true;
  } catch {
    return false;
  }
}

const PAGE_COVER_SUFFIX = "-page";
const PAGE_FETCH_MS = 8000;

/**
 * Swap a like's cover for the game's own share image (`og:image`, then
 * `twitter:image`). Only for origins Jamful has permission for. Two requests,
 * both without cookies and both to the game's side: its page, then the image.
 * Nothing goes to Jamful's servers. Any failure keeps the cover it had.
 */
export async function pullCoverFromPage(id: string): Promise<boolean> {
  try {
    const like = (await readLikes()).find((l) => l.id === id);
    if (!like || like.coverId?.endsWith(PAGE_COVER_SUFFIX) || findRegistryGame(like.url)?.cover) return false;
    if (!(await hasHostPermission(like.url))) return false;

    const page = await fetch(like.url, { credentials: "omit", signal: AbortSignal.timeout(PAGE_FETCH_MS) });
    if (!page.ok || !(page.headers.get("content-type") ?? "").includes("html")) return false;
    const src = pickMetaImage((await page.text()).slice(0, 300_000), page.url);
    if (!src) return false;

    const res = await fetch(src, { credentials: "omit", signal: AbortSignal.timeout(PAGE_FETCH_MS) });
    if (!res.ok) return false;
    const blob = await res.blob();
    if (!blob.type.startsWith("image/") || blob.size > 8_000_000) return false;

    const coverId = `${id}${PAGE_COVER_SUFFIX}`;
    await putCover(coverId, await downscaleToJpeg(blob));
    return await withLikes<boolean>(async (stored) => {
      const record = stored.items[id];
      if (!record) {
        await deleteCover(coverId).catch(() => undefined);
        return { next: null, result: false };
      }
      if (record.coverId && record.coverId !== coverId) await deleteCover(record.coverId).catch(() => undefined);
      return { next: { ...stored, items: { ...stored.items, [id]: { ...record, coverId } } }, result: true };
    });
  } catch {
    return false;
  }
}

/** Like the game a tab is on, or its page when it is not a game Jamful knows. */
export async function likeTab(tabId: number): Promise<LikeRecord> {
  const tab = await browser.tabs.get(tabId).catch(() => undefined);
  const game = await gameInTab(tab, await readLikes());
  if (game?.like) return game.like;
  const page = game ? normalizeGameUrl(game.url) : isLikeableUrl(tab?.url) ? normalizeGameUrl(tab?.url) : null;
  if (!tab || !page) throw new BgError("not_likeable");

  const id = crypto.randomUUID();
  // Capture before taking the lock so a slow capture does not block play tracking.
  const hasCover = !game?.registry?.cover && tab.active && (await captureCover(tab, id));

  const result = await withLikes<LikeTabResult>(async (stored) => {
    const again = Object.values(stored.items).find((l) => l.url === page.url);
    if (again) {
      if (hasCover) await deleteCover(id).catch(() => undefined);
      return { next: null, result: { like: again, created: false } };
    }
    const record: LikeRecord = {
      id,
      url: page.url,
      origin: page.origin,
      title: cleanTitle(game?.title ?? tab.title, titleFromUrl(page.url)),
      iconUrl: cleanIconUrl(game?.registry?.icon_url) ?? cleanIconUrl(tab.favIconUrl),
      coverId: hasCover ? id : null,
      likedAt: Date.now(),
      lastPlayedAt: null,
      playCount: 0,
      totalPlayMs: 0,
      pinned: false,
      tags: [],
      registryGameId: game?.registry?.id ?? null,
      sharePresence: true,
      trackingEnabled: await hasHostPermission(page.url),
    };
    return {
      next: { ...stored, items: { ...stored.items, [id]: record } },
      result: { like: record, created: true },
    };
  });
  if (result.created) void recordUsageLike(result.like.url);
  // Permission already there (another like on this origin): fetch the share image now.
  if (result.created && result.like.trackingEnabled) void pullCoverFromPage(result.like.id);
  return result.like;
}

/** Remove a like and its cover; release the origin permission if no other like uses it. */
export async function unlike(id: string): Promise<RemovedLike | null> {
  const removed = await withLikes<RemovedLike | null>(async (stored) => {
    const record = stored.items[id];
    if (!record) return { next: null, result: null };
    let cover: string | null = null;
    if (record.coverId) {
      const blob = await getCoverBlob(record.coverId).catch(() => null);
      cover = blob ? await blobToDataUrl(blob) : null;
      await deleteCover(record.coverId).catch(() => undefined);
    }
    const items = { ...stored.items };
    delete items[id];
    return { next: { ...stored, items }, result: { record, cover } };
  });
  if (removed) {
    void recordUsageUnlike(removed.record.url);
    await releaseUnusedPermission(removed.record.url);
  }
  return removed;
}

async function releaseUnusedPermission(url: string): Promise<void> {
  const pattern = hostPermissionPattern(url);
  if (!pattern) return;
  const stillUsed = (await readLikes()).some((l) => hostPermissionPattern(l.url) === pattern);
  if (!stillUsed) await removeHostPatterns([pattern]);
}

/** Undo for `unlike`: put the record and cover back. Tracking is re-derived from the permission. */
export async function restoreLike(removed: RemovedLike): Promise<LikeRecord> {
  const n = normalizeGameUrl(removed.record?.url);
  if (!n) throw new BgError("invalid_request");
  const { record, restored } = await withLikes<{ record: LikeRecord; restored: boolean }>(async (stored) => {
    const existing = Object.values(stored.items).find((l) => l.url === n.url);
    if (existing) return { next: null, result: { record: existing, restored: false } };
    let coverId: string | null = null;
    if (removed.cover) {
      try {
        coverId = removed.record.id;
        await putCover(coverId, await dataUrlToBlob(removed.cover));
      } catch {
        coverId = null;
      }
    }
    const record: LikeRecord = {
      ...removed.record,
      url: n.url,
      origin: n.origin,
      coverId,
      trackingEnabled: await hasHostPermission(n.url),
    };
    return { next: { ...stored, items: { ...stored.items, [record.id]: record } }, result: { record, restored: true } };
  });
  // Nets out the unlike recorded the same day.
  if (restored) void recordUsageLike(record.url);
  return record;
}

export async function updateLike(id: string, patch: LikePatch): Promise<LikeRecord> {
  return withLikes(async (stored) => {
    const record = stored.items[id];
    if (!record) throw new BgError("like_not_found");
    const next = applyLikePatch(record, patch ?? {});
    return { next: { ...stored, items: { ...stored.items, [id]: next } }, result: next };
  });
}

export async function importLikes(json: string): Promise<ImportLikesResult> {
  let parsed;
  try {
    parsed = parseLikesExport(json);
  } catch (e) {
    throw new BgError("import_invalid", e instanceof LikesImportError ? e.message : undefined);
  }
  return withLikes(async (stored) => {
    const merge = mergeImportedLikes(Object.values(stored.items), parsed.likes, () => crypto.randomUUID());
    const items: Record<string, LikeRecord> = {};
    for (const r of merge.records) items[r.id] = r;
    const needing = new Set<string>();
    for (const { record, cover } of merge.added) {
      if (cover && record.coverId) {
        try {
          await putCover(record.coverId, await dataUrlToBlob(cover));
        } catch {
          items[record.id] = { ...record, coverId: null };
        }
      }
      const granted = await hasHostPermission(record.url);
      items[record.id] = { ...items[record.id]!, trackingEnabled: granted };
      const pattern = hostPermissionPattern(record.url);
      if (!granted && pattern && canTrackUrl(record.url)) needing.add(pattern);
    }
    return {
      next: { ...stored, items },
      result: {
        added: merge.added.length,
        merged: merge.merged,
        invalid: parsed.invalid,
        originsNeedingPermission: [...needing],
      },
    };
  });
}

/** Re-derive `trackingEnabled` for every like from the granted host permissions. */
export async function reconcilePermissions(): Promise<boolean> {
  const granted: string[] = [];
  const changed = await reconcileTracking(granted);
  // Newly allowed origins: their games can now show their own share image.
  for (const id of granted) void pullCoverFromPage(id);
  return changed;
}

function reconcileTracking(newlyGranted: string[]): Promise<boolean> {
  return withLikes(async (stored) => {
    let changed = false;
    const items = { ...stored.items };
    const cache = new Map<string, boolean>();
    for (const [id, record] of Object.entries(items)) {
      const pattern = hostPermissionPattern(record.url) ?? record.url;
      let granted = cache.get(pattern);
      if (granted === undefined) {
        granted = await hasHostPermission(record.url);
        cache.set(pattern, granted);
      }
      if (granted !== record.trackingEnabled) {
        items[id] = { ...record, trackingEnabled: granted };
        changed = true;
        if (granted) newlyGranted.push(id);
      }
    }
    return { next: changed ? { ...stored, items } : null, result: changed };
  });
}

/** Apply play credits from the tracker. */
export async function applyPlayCredits(credits: readonly PlayCredit[]): Promise<void> {
  if (credits.length === 0) return;
  await withLikes(async (stored) => {
    const items = { ...stored.items };
    let changed = false;
    for (const c of credits) {
      const record = items[c.likeId];
      if (!record) continue;
      items[c.likeId] = applyPlayCredit(record, c);
      changed = true;
    }
    return { next: changed ? { ...stored, items } : null, result: undefined };
  });
}
