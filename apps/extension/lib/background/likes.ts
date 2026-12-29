/**
 * Saved games on this browser ("likes" in code; background only). All changes go
 * through `withLikes`, so the play tracker, the account's copy (saved.ts) and
 * the UI never overwrite each other.
 */
import { browser, type Browser } from "wxt/browser";
import {
  applyLikePatch,
  applyPlayCredit,
  cleanIconUrl,
  cleanTitle,
  isLikeableUrl,
  normalizeGameUrl,
  titleFromUrl,
  type LikePatch,
  type LikeRecord,
  type PlayCredit,
} from "@jamful/extension-core";
import type { GameFacts } from "@jamful/shared";
import { blobToDataUrl, dataUrlToBlob, deleteCover, downscaleToJpeg, getCoverBlob, putCover } from "../covers";
import type { RemovedLike } from "../messages";
import { isSendable } from "../sendable";
import { STORAGE_KEYS } from "../storage-keys";
import { coerceSavedSync, coerceStoredLikes, likesList, type PendingSave, type SavedSync } from "../state";
import { BgError, createQueue, getStored, setStored } from "./storage";
import { gameInTab } from "./tabs";
import { recordUsageLike, recordUsageUnlike } from "./usage";

const likesQueue = createQueue();

export type Items = Record<string, LikeRecord>;

export async function readLikes(): Promise<LikeRecord[]> {
  return likesList(coerceStoredLikes(await getStored(STORAGE_KEYS.likes)));
}

/**
 * Run a read-modify-write on the saved games and what the account has yet to
 * hear, serialized. Both are written at once, so stopping halfway loses
 * neither. What `fn` leaves out of its answer is not written.
 */
export function withLikes<T>(
  fn: (items: Items, sync: SavedSync) => Promise<{ items?: Items; sync?: SavedSync; result: T }>,
): Promise<T> {
  return likesQueue(async () => {
    const stored = await browser.storage.local.get([STORAGE_KEYS.likes, STORAGE_KEYS.savedSync]);
    const next = await fn(
      coerceStoredLikes(stored[STORAGE_KEYS.likes]).items,
      coerceSavedSync(stored[STORAGE_KEYS.savedSync]),
    );
    const values: Record<string, unknown> = {};
    if (next.items) values[STORAGE_KEYS.likes] = { version: 1, items: next.items };
    if (next.sync) values[STORAGE_KEYS.savedSync] = next.sync;
    if (Object.keys(values).length > 0) await setStored(values);
    return next.result;
  });
}

/**
 * Note that the account has to hear about this game. Signed out only a removal is noted, for signing in to the
 * same account again: what was saved in the meantime is found then. An anonymous account only hears of curated games.
 */
export function withPending(sync: SavedSync, like: LikeRecord, op: PendingSave["op"], curated?: boolean): SavedSync {
  const { url } = like;
  const { [url]: _, ...others } = sync.outbox;
  if (!isSendable(url)) return { ...sync, outbox: others };
  const pending = (curated?: boolean): PendingSave => ({
    op,
    id: crypto.randomUUID(),
    ...(curated === undefined ? {} : { curated }),
  });
  return {
    ...sync,
    outbox: sync.signedIn || (op === "remove" && sync.accountId) ? { ...others, [url]: pending(curated) } : others,
    ...(sync.anonymous && like.curatedAt != null
      ? { curatedOutbox: { ...sync.curatedOutbox, [url]: pending(op === "save" ? true : undefined) } }
      : {}),
  };
}

/** The same for a game just saved. Saved again before its removal got through, it may still have its star there. */
function withPendingSave(sync: SavedSync, like: LikeRecord): SavedSync {
  const before = sync.outbox[like.url];
  const curated = like.curatedAt != null ? true : before?.op === "remove" ? false : before?.curated;
  return withPending(sync, like, "save", curated);
}

/** A saved game with nothing known yet but its address, its name and what is in `fields`. */
export function newLike(url: string, title: string, fields: Partial<LikeRecord> = {}): LikeRecord {
  return {
    id: crypto.randomUUID(),
    url,
    origin: new URL(url).origin,
    title: cleanTitle(title, titleFromUrl(url)),
    iconUrl: null,
    coverId: null,
    cover: null,
    genres: [],
    likedAt: Date.now(),
    lastPlayedAt: null,
    playCount: 0,
    totalPlayMs: 0,
    pinned: false,
    tags: [],
    curatedAt: null,
    inAccount: false,
    ...fields,
  };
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

/** Save the game a tab is on, or its page when it is not a game Jamful knows. */
export async function likeTab(tabId: number): Promise<LikeRecord> {
  const tab = await browser.tabs.get(tabId).catch(() => undefined);
  const game = await gameInTab(tab, await readLikes());
  if (game?.like) return game.like;
  const page = game ? normalizeGameUrl(game.url) : isLikeableUrl(tab?.url) ? normalizeGameUrl(tab?.url) : null;
  if (!tab || !page) throw new BgError("not_likeable");

  const id = crypto.randomUUID();
  // Capture before taking the lock so a slow capture does not block play tracking.
  const hasCover = !game?.facts?.cover && tab.active && (await captureCover(tab, id));
  const like = newLike(page.url, game?.title ?? tab.title ?? "", { ...game?.facts, id, coverId: hasCover ? id : null });
  like.iconUrl ??= cleanIconUrl(tab.favIconUrl);
  const saved = await addLike(like);
  if (hasCover && saved.id !== id) await deleteCover(id).catch(() => undefined);
  return saved;
}

/** Save a game you are not on. */
export async function likeGame(url: string, title: string, facts: GameFacts): Promise<LikeRecord> {
  const page = isLikeableUrl(url) ? normalizeGameUrl(url) : null;
  if (!page) throw new BgError("not_likeable");
  return addLike(newLike(page.url, title, facts));
}

/** Add it, or return the one already there for its address. */
async function addLike(like: LikeRecord): Promise<LikeRecord> {
  const { record, added } = await withLikes<{ record: LikeRecord; added: boolean }>(async (items, sync) => {
    const existing = Object.values(items).find((l) => l.url === like.url);
    if (existing) return { result: { record: existing, added: false } };
    const record = { ...like, inAccount: false, curatedAt: sync.signedIn || sync.anonymous ? like.curatedAt : null };
    return {
      items: { ...items, [record.id]: record },
      sync: withPendingSave(sync, record),
      result: { record, added: true },
    };
  });
  // After an undo this nets out the removal recorded the same day.
  if (added) void recordUsageLike(record.url);
  return record;
}

/** Remove a saved game and its cover. */
export async function unlike(id: string): Promise<RemovedLike | null> {
  const removed = await withLikes<RemovedLike | null>(async (items, sync) => {
    const { [id]: record, ...others } = items;
    if (!record) return { result: null };
    let cover: string | null = null;
    if (record.coverId) {
      const blob = await getCoverBlob(record.coverId).catch(() => null);
      cover = blob ? await blobToDataUrl(blob) : null;
      await deleteCover(record.coverId).catch(() => undefined);
    }
    return { items: others, sync: withPending(sync, record, "remove"), result: { record, cover } };
  });
  if (removed) void recordUsageUnlike(removed.record.url);
  return removed;
}

/** Undo for `unlike`: put the record, its cover and its star back. */
export async function restoreLike(removed: RemovedLike): Promise<LikeRecord> {
  const n = normalizeGameUrl(removed.record?.url);
  if (!n || typeof removed.record.id !== "string") throw new BgError("invalid_request");
  let coverId: string | null = null;
  if (removed.cover) {
    coverId = removed.record.id;
    await dataUrlToBlob(removed.cover)
      .then((blob) => putCover(removed.record.id, blob))
      .catch(() => (coverId = null));
  }
  return addLike({ ...removed.record, url: n.url, origin: n.origin, coverId });
}

export async function updateLike(id: string, patch: LikePatch): Promise<LikeRecord> {
  return withLikes(async (items, sync) => {
    const record = items[id];
    if (!record) throw new BgError("like_not_found");
    const next = applyLikePatch(record, patch ?? {});
    return {
      items: { ...items, [id]: next },
      // Of what can be edited, the account keeps only the title.
      ...(next.title === record.title
        ? {}
        : { sync: withPending(sync, next, "save", sync.outbox[record.url]?.curated) }),
      result: next,
    };
  });
}

/** Apply play credits from the tracker. */
export async function applyPlayCredits(credits: readonly PlayCredit[]): Promise<void> {
  if (credits.length === 0) return;
  await withLikes(async (items) => {
    const changed: Items = {};
    for (const c of credits) {
      const record = changed[c.likeId] ?? items[c.likeId];
      if (record) changed[c.likeId] = applyPlayCredit(record, c);
    }
    return { ...(Object.keys(changed).length > 0 ? { items: { ...items, ...changed } } : {}), result: undefined };
  });
}
