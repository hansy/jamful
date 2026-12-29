/**
 * The account's copy of the saved games (background only).
 *
 * This browser's storage is what everything works on, signed out too. Changes
 * wait in an outbox, written together with the change itself, until the server
 * has them. When its list is read, it wins, except over what is still waiting.
 *
 * An anonymous account only gets the curated games. Saved ones stay here until
 * there is a Jamful account to keep them in.
 */
import { isJamfulApiError } from "@jamful/extension-api";
import { DISCOVER_MAX_GAMES, SAVED_MAX_BATCH, SAVED_MAX_GAMES, type DiscoverResponse, type SavedGamesResponse } from "@jamful/shared";
import type { LikeRecord } from "@jamful/extension-core";
import { deleteCover } from "../covers";
import { hasDataConsent } from "../permissions";
import { isSendable } from "../sendable";
import { emptySavedSync, type PendingSave, type SavedSync } from "../state";
import { apiClient } from "./api";
import { newLike, readLikes, withLikes, type Items } from "./likes";
import { BgError, createQueue, getToken } from "./storage";

/** Reading the whole list again at most this often, unless someone is looking at it. */
const FRESH_MS = 10 * 60_000;
export const GAMES_PAGE_FRESH_MS = 5_000;

/** One conversation with the server at a time, so its list never predates something it was just told. */
const queue = createQueue();

type Entry = { url: string; pending: PendingSave };

// ---- Telling the account -------------------------------------------------------

/** Send what is waiting. Rejects when some of it could not be sent; it stays for the next time. */
export function flushSaved(): Promise<void> {
  return queue(sendWaiting);
}

export async function hasUnsentSaves(): Promise<boolean> {
  const sync = await readSync();
  return nextBatch(sync).length > 0;
}

const outboxOf = (sync: SavedSync) => (sync.anonymous ? "curatedOutbox" : "outbox");

const readSync = () => withLikes(async (_, sync) => ({ result: sync }));

/** Removals first: they make room. */
function nextBatch(sync: SavedSync): Entry[] {
  if (!sync.signedIn && !sync.anonymous) return [];
  const waiting = Object.entries(sync[outboxOf(sync)]).map(([url, pending]) => ({ url, pending }));
  const removals = waiting.filter((e) => e.pending.op === "remove");
  const batch = removals.length > 0 || (sync.full && !sync.anonymous) ? removals : waiting;
  return batch.slice(0, SAVED_MAX_BATCH);
}

async function sendWaiting(): Promise<void> {
  if (!(await getToken()) || !(await hasDataConsent("browsingActivity"))) return;
  for (;;) {
    const sync = await readSync();
    const batch = nextBatch(sync);
    if (batch.length === 0) return;
    if (batch[0]!.pending.op === "remove") {
      await apiClient().removeSavedGames(batch.map((e) => e.url));
      await settle(sync.accountId, batch, { full: false });
    } else {
      await sendSaves(sync.accountId, batch);
    }
  }
}

async function sendSaves(accountId: string | null, batch: Entry[]): Promise<void> {
  const byUrl = new Map((await readLikes()).map((l) => [l.url, l]));
  // One removed since then has its removal waiting instead.
  const there = batch.filter((e) => byUrl.has(e.url));
  try {
    if (there.length > 0) {
      await apiClient().saveGames(
        there.map(({ url }) => ({ url, title: byUrl.get(url)!.title, saved_at: byUrl.get(url)!.likedAt })),
      );
    }
    for (const { url, pending } of there) {
      if (pending.curated === undefined) continue;
      // One put back by Undo keeps its place on the profile.
      const since = byUrl.get(url)!.curatedAt ?? undefined;
      await apiClient().setCurated({ url, curated: pending.curated, curated_at: pending.curated ? since : undefined });
    }
  } catch (error) {
    const full = isJamfulApiError(error, "library_full");
    if (!full && !isJamfulApiError(error, "invalid_request")) throw error;
    // The server turns down a whole batch for one game, or for not all fitting: find out which.
    if (batch.length > 1) {
      const half = Math.ceil(batch.length / 2);
      await sendSaves(accountId, batch.slice(0, half));
      if (!(await readSync()).full) await sendSaves(accountId, batch.slice(half));
      return;
    }
    if (full && !(await readSync()).anonymous) await settle(accountId, [], { full: true });
    else await settle(accountId, batch, {}, false);
    return;
  }
  await settle(accountId, batch, {});
}

/** Take answered entries out of the outbox, unless something newer has replaced them. */
function settle(accountId: string | null, batch: Entry[], change: Partial<SavedSync>, accepted = true): Promise<void> {
  return withLikes<void>(async (items, sync) => {
    if (sync.accountId !== accountId) return { result: undefined };
    const box = outboxOf(sync);
    // `inAccount` is about a Jamful account.
    const saved = new Set(accepted && !sync.anonymous ? batch.filter((e) => e.pending.op === "save").map((e) => e.url) : []);
    const outbox = { ...sync[box] };
    for (const { url, pending } of batch) if (outbox[url]?.id === pending.id) delete outbox[url];
    return {
      sync: { ...sync, ...(sync.anonymous ? {} : change), [box]: outbox },
      ...(saved.size > 0
        ? { items: mapItems(items, (l) => (saved.has(l.url) && !l.inAccount ? { ...l, inAccount: true } : l)) }
        : {}),
      result: undefined,
    };
  });
}

function mapItems(items: Items, fn: (like: LikeRecord) => LikeRecord): Items {
  return Object.fromEntries(Object.entries(items).map(([id, like]) => [id, fn(like)]));
}

// ---- Hearing from the account ----------------------------------------------------

/** Send what is waiting, then take over the account's list if it was last read longer than `freshMs` ago. */
export function refreshSaved(freshMs = FRESH_MS): Promise<void> {
  return queue(async () => {
    // Anything that did not get through is left alone below.
    await sendWaiting().catch(() => undefined);
    const { signedIn, accountId, fetchedAt } = await readSync();
    if (!signedIn || (fetchedAt != null && Date.now() - fetchedAt < freshMs)) return;
    const { games } = await apiClient().getSaved();
    await takeOver(accountId, games);
  });
}

async function takeOver(accountId: string | null, games: SavedGamesResponse["games"]): Promise<void> {
  const gone = await withLikes<LikeRecord[]>(async (items, before) => {
    if (!before.signedIn || before.accountId !== accountId) return { result: [] };
    const theirs = new Map(games.map((g) => [g.url, g]));
    const now = Date.now();
    const next: Items = {};
    const removed: LikeRecord[] = [];
    const outbox = { ...before.outbox };
    for (const like of Object.values(items)) {
      const game = theirs.get(like.url);
      theirs.delete(like.url);
      if (before.outbox[like.url]) next[like.id] = like;
      else if (game) next[like.id] = withAccountCopy(like, game);
      else if (like.inAccount) removed.push(like);
      else {
        next[like.id] = like;
        if (isSendable(like.url)) outbox[like.url] = { op: "save", id: crypto.randomUUID() };
      }
    }
    for (const game of theirs.values()) {
      if (before.outbox[game.url]) continue;
      const like = newLike(game.url, game.title);
      next[like.id] = withAccountCopy(like, game);
    }
    const full = before.full && games.length >= SAVED_MAX_GAMES;
    return { items: next, sync: { ...before, outbox, fetchedAt: now, full }, result: removed };
  });
  await forget(gone);
}

function withAccountCopy(like: LikeRecord, game: SavedGamesResponse["games"][number]): LikeRecord {
  return {
    ...like,
    title: game.title || like.title,
    genres: game.genres,
    cover: game.cover,
    likedAt: game.saved_at,
    curatedAt: game.curated_at,
    inAccount: true,
  };
}

/** Clean up after games that left this browser because of the account. */
async function forget(likes: readonly LikeRecord[]): Promise<void> {
  await Promise.all(likes.map((l) => l.coverId && deleteCover(l.coverId).catch(() => undefined)));
}

// ---- The star ----------------------------------------------------------------------

/** Put a saved game on the profile, or take it off. Resolves once the server has it. */
export async function curate(id: string, curated: boolean, since?: number): Promise<LikeRecord> {
  if (!(await getToken())) throw new BgError("no_account");
  return queue(async () => {
    const like = (await readLikes()).find((l) => l.id === id);
    if (!like) throw new BgError("like_not_found");
    if (!isSendable(like.url)) throw new BgError("not_curatable");
    const { accountId, outbox, anonymous } = await readSync();
    if (anonymous) {
      if (curated) await apiClient().saveGames([{ url: like.url, title: like.title, saved_at: like.likedAt }]);
      if (curated) await apiClient().setCurated({ url: like.url, curated, curated_at: since });
      else await apiClient().removeSavedGames([like.url]);
      return withStar(id, curated, since);
    }
    const pending = outbox[like.url];
    if (pending?.op === "save") {
      await sendSaves(accountId, [{ url: like.url, pending }]);
      if ((await readSync()).outbox[like.url]?.id === pending.id) throw new BgError("library_full");
    }
    try {
      await apiClient().setCurated({ url: like.url, curated, curated_at: since });
    } catch (error) {
      if (!isJamfulApiError(error, "not_found")) throw error;
      // Removed on another computer.
      await takeOver(accountId, (await apiClient().getSaved()).games);
      throw new BgError("like_not_found");
    }
    return withStar(id, curated, since);
  });
}

function withStar(id: string, curated: boolean, since?: number): Promise<LikeRecord> {
  return withLikes<LikeRecord>(async (items, sync) => {
    const current = items[id];
    if (!current) throw new BgError("like_not_found");
    const next = { ...current, curatedAt: curated ? (since ?? Date.now()) : null };
    // An anonymous account has just been told all it should know about this game.
    const { [current.url]: _, ...curatedOutbox } = sync.curatedOutbox;
    return { items: { ...items, [id]: next }, sync: { ...sync, curatedOutbox }, result: next };
  });
}

/** Discover leaves out what you have saved, so the server hears about that first. */
export async function getDiscover(): Promise<DiscoverResponse> {
  if (!(await getToken())) throw new BgError("no_account");
  await flushSaved().catch(() => undefined);
  const { games } = await apiClient().getDiscover();
  const saved = new Set((await readLikes()).map((l) => l.url));
  return { games: games.filter((g) => !saved.has(g.url)).slice(0, DISCOVER_MAX_GAMES) };
}

// ---- Signing in and out --------------------------------------------------------------

/** An anonymous account was made. It starts out empty, and so does what it has to hear. */
export function connectAnonymous(): Promise<void> {
  return withLikes<void>(async (_, sync) => ({
    sync: { ...sync, signedIn: false, anonymous: true, curatedOutbox: {} },
    result: undefined,
  }));
}

/**
 * Signed in: everything this browser has that the account may not goes into the
 * outbox. Games that came from someone else's account make way first, except the
 * ones curated with an anonymous account, which are in this one now.
 */
export async function connectSaved(accountId: string): Promise<void> {
  const gone = await withLikes<LikeRecord[]>(async (items, before) => {
    const switched = before.accountId !== null && before.accountId !== accountId;
    const leaves = (l: LikeRecord) => switched && l.inAccount && l.curatedAt == null;
    const removed = Object.values(items).filter(leaves);
    const kept = Object.fromEntries(Object.entries(items).filter(([, l]) => !leaves(l)));
    const outbox = { ...(switched ? {} : before.outbox), ...before.curatedOutbox };
    const sync: SavedSync = { ...emptySavedSync(), signedIn: true, accountId, outbox };
    for (const like of Object.values(kept)) {
      if (like.inAccount || outbox[like.url] || !isSendable(like.url)) continue;
      outbox[like.url] = { op: "save", id: crypto.randomUUID() };
    }
    return { items: kept, sync, result: removed };
  });
  await forget(gone);
}

/** Signed out: the games stay, without their stars. `deleted`: the account is gone, so none of them are in it. */
export function disconnectSaved(deleted = false): Promise<void> {
  return withLikes<void>(async (items, sync) => ({
    // An anonymous account leaves without a trace of it in what is known about a Jamful one.
    items: mapItems(items, (l) => ({ ...l, curatedAt: null, inAccount: l.inAccount && (sync.anonymous || !deleted) })),
    sync: {
      ...sync,
      signedIn: false,
      anonymous: false,
      curatedOutbox: {},
      ...(deleted && !sync.anonymous ? { accountId: null, outbox: {} } : {}),
    },
    result: undefined,
  }));
}
