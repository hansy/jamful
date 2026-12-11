/**
 * React hooks over the stores in `lib/stores.ts`. Each re-renders when the
 * underlying storage changes (from any extension context).
 */
import { useCallback, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { mergeFriendsWithFeed, type FriendWithPresence, type LikeRecord } from "@jamful/extension-core";
import { getCurrentTab, likeForTab, refreshSocial, type CurrentTab } from "./client";
import { getCoverObjectUrl } from "./covers";
import {
  accountStore,
  emailFlowStore,
  feedStore,
  friendsStore,
  likesStore,
  playStateStore,
  selfPresenceStore,
  settingsStore,
  type ReadableStore,
} from "./stores";

export function useStore<T>(store: ReadableStore<T>): T {
  return useSyncExternalStore(store.subscribe, store.getSnapshot, store.getSnapshot);
}

/** True once the store has read storage (use to avoid flashing empty states). */
export function useStoreLoaded(store: ReadableStore<unknown>): boolean {
  return useSyncExternalStore(store.subscribe, store.isLoaded, store.isLoaded);
}

export const useLikes = () => useStore(likesStore);
export const useAccount = () => useStore(accountStore);
export const useFeed = () => useStore(feedStore);
export const useFriends = () => useStore(friendsStore);
export const useSelfPresence = () => useStore(selfPresenceStore);
export const usePlayState = () => useStore(playStateStore);
export const useSettings = () => useStore(settingsStore);
export const useEmailFlow = () => useStore(emailFlowStore);

/**
 * Current tab for the popup plus its matching like (live as likes change).
 * `tab` is null while loading. Call `reload()` after liking if you need fresh
 * `hasPermission`; `like.trackingEnabled` updates on its own.
 */
export function useCurrentTab(): { tab: CurrentTab | null; like: LikeRecord | null; reload: () => void } {
  const likes = useLikes();
  const [tab, setTab] = useState<CurrentTab | null>(null);
  const [nonce, setNonce] = useState(0);
  useEffect(() => {
    let cancelled = false;
    void getCurrentTab().then((t) => {
      if (!cancelled) setTab(t);
    });
    return () => {
      cancelled = true;
    };
  }, [nonce]);
  return { tab, like: tab ? likeForTab(tab, likes) : null, reload: () => setNonce((n) => n + 1) };
}

/** Object URL for a like's cover, or null (no cover / loading). */
export function useCoverUrl(coverId: string | null | undefined): string | null {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    let cancelled = false;
    setUrl(null);
    if (!coverId) return;
    void getCoverObjectUrl(coverId).then((u) => {
      if (!cancelled) setUrl(u);
    });
    return () => {
      cancelled = true;
    };
  }, [coverId]);
  return url;
}

export type FriendsWithPresence = {
  /** Every friend, those playing now first (with `playing` set), then the rest; each group by username. */
  rows: FriendWithPresence[];
  /** True once the friends list has been fetched at least once (avoid flashing an empty state). */
  loaded: boolean;
  /** User-facing error from the last friends or feed refresh, or null. */
  error: string | null;
  /** True while `refresh()` (or the mount refresh) is running. */
  refreshing: boolean;
  /** Refresh feed and friends now. Never rejects. */
  refresh: () => Promise<void>;
};

/**
 * The popup's single friends list, built from `friendsStore` + `feedStore`
 * (no extra API calls). By default it refreshes both once on mount when an
 * account exists; the feed also refreshes every 60 s in the background.
 */
export function useFriendsWithPresence(opts: { refreshOnMount?: boolean } = {}): FriendsWithPresence {
  const refreshOnMount = opts.refreshOnMount !== false;
  const account = useAccount();
  const friends = useFriends();
  const feed = useFeed();
  const [refreshing, setRefreshing] = useState(false);
  const refresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshSocial();
    } finally {
      setRefreshing(false);
    }
  }, []);
  const active = account.status === "active";
  useEffect(() => {
    if (refreshOnMount && active) void refresh();
  }, [refreshOnMount, active, refresh]);
  const rows = useMemo(
    () => (active ? mergeFriendsWithFeed(friends.data?.friends ?? [], feed.feed?.entries ?? []) : []),
    [active, friends.data, feed.feed],
  );
  return {
    rows,
    loaded: friends.data != null,
    error: friends.error ?? feed.error,
    refreshing,
    refresh,
  };
}
