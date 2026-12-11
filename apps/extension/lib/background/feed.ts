/** Feed and friends caches, alarms and the toolbar icon (background only). */
import { browser } from "wxt/browser";
import { coerceFeedResponse, matchTrackedLike, type LikeRecord } from "@jamful/extension-core";
import { applyTabLook, applyToolbarPresentation, forgetTabLook, type TabLook } from "../toolbar-icon";
import { userFriendlyError } from "../user-facing-errors";
import type { FeedCache, FriendsCache } from "../state";
import { apiClient } from "./api";
import { readLikes } from "./likes";
import {
  getFeedCache,
  getFriendsCache,
  getToken,
  isInvisible,
  setFeedCache,
  setFriendsCache,
} from "./storage";

export const FEED_ALARM = "jamful-feed";
export const ME_REFRESH_ALARM = "jamful-me-refresh";
/** Background refreshes are skipped while the cache is younger than this (unless forced). */
export const FEED_CACHE_MIN_REFRESH_MS = 45_000;

let feedInFlight: Promise<FeedCache> | null = null;
let friendsInFlight: Promise<FriendsCache> | null = null;

/** Create or clear the periodic alarms depending on whether an account exists. */
export async function ensureSocialAlarms(): Promise<void> {
  const token = await getToken();
  if (!token) {
    await browser.alarms.clear(FEED_ALARM).catch(() => undefined);
    await browser.alarms.clear(ME_REFRESH_ALARM).catch(() => undefined);
    return;
  }
  if (!(await browser.alarms.get(FEED_ALARM))) {
    await browser.alarms.create(FEED_ALARM, { delayInMinutes: 1, periodInMinutes: 1 });
  }
  if (!(await browser.alarms.get(ME_REFRESH_ALARM))) {
    await browser.alarms.create(ME_REFRESH_ALARM, { delayInMinutes: 60, periodInMinutes: 6 * 60 });
  }
}

export function refreshFeed(force = false): Promise<FeedCache> {
  if (feedInFlight) return feedInFlight;
  feedInFlight = (async () => {
    const existing = await getFeedCache();
    const token = await getToken();
    if (!token) {
      await refreshToolbar();
      return existing;
    }
    if (!force && existing.fetchedAt != null && Date.now() - existing.fetchedAt < FEED_CACHE_MIN_REFRESH_MS) {
      await refreshToolbar();
      return existing;
    }
    let next: FeedCache;
    try {
      const feed = coerceFeedResponse(await apiClient().getFeed()) ?? { entries: [], pending_requests: 0 };
      next = { feed, fetchedAt: Date.now(), error: null };
      const friends = (await getFriendsCache()).data;
      if (friends) {
        // Refresh the friends list when requests changed or a playing friend is not in it yet
        // (accepted elsewhere), so the popup's merged friends list stays complete.
        const known = new Set(friends.friends.map((f) => f.id));
        if (
          feed.pending_requests !== (existing.feed?.pending_requests ?? 0) ||
          feed.entries.some((e) => !known.has(e.friend.id))
        ) {
          void refreshFriends();
        }
      }
    } catch (error) {
      next = {
        ...existing,
        error: userFriendlyError(error, "Jamful couldn't refresh friend activity. Try again shortly."),
      };
    }
    // The token may have been cleared (401) while fetching.
    if (await getToken()) await setFeedCache(next);
    await refreshToolbar();
    return next;
  })().finally(() => {
    feedInFlight = null;
  });
  return feedInFlight;
}

export function refreshFriends(): Promise<FriendsCache> {
  if (friendsInFlight) return friendsInFlight;
  friendsInFlight = (async () => {
    const existing = await getFriendsCache();
    if (!(await getToken())) return existing;
    let next: FriendsCache;
    try {
      next = { data: await apiClient().getFriends(), fetchedAt: Date.now(), error: null };
    } catch (error) {
      next = { ...existing, error: userFriendlyError(error, "Jamful couldn't load your friends. Try again.") };
    }
    if (await getToken()) await setFriendsCache(next);
    return next;
  })().finally(() => {
    friendsInFlight = null;
  });
  return friendsInFlight;
}

/**
 * The game a tab broadcasts: a liked game Jamful is allowed on, while you are
 * visible. Its button is amber and says "Playing <game>"; every other tab is
 * grey. A tab's address is only readable on sites you allowed.
 */
function broadcastFor(url: string | undefined, likes: readonly LikeRecord[], invisible: boolean): LikeRecord | null {
  if (invisible || !url) return null;
  const like = matchTrackedLike(url, likes);
  return like?.sharePresence ? like : null;
}

function paint(tabId: number, like: LikeRecord | null, pending: boolean): Promise<void> {
  const look: TabLook = like ? "liked" : "plain";
  return applyTabLook(tabId, look, pending, like?.title ?? null);
}

async function pendingRequests(): Promise<number> {
  if (!(await getToken())) return 0;
  return (await getFeedCache()).feed?.pending_requests ?? 0;
}

/** Paint one tab straight away when it loads or changes address. */
export async function paintTab(tabId: number, url: string | undefined): Promise<void> {
  forgetTabLook(tabId);
  const [likes, invisible, pending] = await Promise.all([readLikes(), isInvisible(), pendingRequests()]);
  await paint(tabId, broadcastFor(url, likes, invisible), pending > 0);
}

async function paintTabs(likes: readonly LikeRecord[], invisible: boolean, pending: boolean): Promise<void> {
  const tabs = await browser.tabs.query({}).catch(() => []);
  await Promise.all(
    tabs.map((tab) => (tab.id == null ? undefined : paint(tab.id, broadcastFor(tab.url, likes, invisible), pending))),
  );
}

/** Redraw the toolbar button from the stored account, feed, status and likes. */
export async function refreshToolbar(): Promise<void> {
  const token = await getToken();
  const [feed, invisible, likes] = await Promise.all([getFeedCache(), isInvisible(), readLikes()]);
  const pending = token ? (feed.feed?.pending_requests ?? 0) : 0;
  await applyToolbarPresentation({
    onlineCount: token ? (feed.feed?.entries.length ?? 0) : null,
    pendingRequests: pending,
  });
  await paintTabs(likes, invisible, pending > 0);
}
