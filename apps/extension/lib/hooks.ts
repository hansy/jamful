/**
 * React hooks over the stores in `lib/stores.ts`. Each re-renders when the
 * underlying storage changes (from any extension context).
 */
import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { browser } from "wxt/browser";
import { mergeFriendsWithFeed, type FriendWithPresence } from "@jamful/extension-core";
import { getHere, refreshSocial } from "./client";
import { getCoverObjectUrl } from "./covers";
import type { Here } from "./messages";
import { CLOSED_ROOM, connectRoom, type RoomConnection, type RoomState } from "./room";
import {
  accountStore,
  emailFlowStore,
  feedStore,
  friendsStore,
  likesStore,
  playStateStore,
  mutedStore,
  visitStore,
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
export const useVisit = () => useStore(visitStore);
export const useMuted = () => useStore(mutedStore);
export const usePlayState = () => useStore(playStateStore);
export const useSettings = () => useStore(settingsStore);
export const useEmailFlow = () => useStore(emailFlowStore);

/**
 * What the tab beside the popup or panel is on; follows the tab as it moves.
 * Null while loading, or when there is no tab.
 */
export function useHere(): Here | null {
  const [here, setHere] = useState<Here | null>(null);
  // Which games are liked, not their play time: reading `here` updates that, and would set off the next read.
  const likes = useLikes()
    .map((l) => `${l.id} ${l.url}`)
    .join();
  const { invisible } = useSettings();
  useEffect(() => {
    let live = true;
    let latest = 0;
    let timer: number | undefined;
    const read = () => {
      const turn = ++latest;
      void getHere()
        .then((next) => {
          if (live && turn === latest) setHere((was) => (JSON.stringify(was) === JSON.stringify(next) ? was : next));
        })
        .catch(() => undefined);
    };
    const soon = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(read, 60);
    };
    read();
    browser.tabs.onUpdated.addListener(soon);
    browser.tabs.onActivated.addListener(soon);
    return () => {
      live = false;
      window.clearTimeout(timer);
      browser.tabs.onUpdated.removeListener(soon);
      browser.tabs.onActivated.removeListener(soon);
    };
  }, [likes, invisible]);
  return here;
}

/** The room of the game beside you: who is there, and its chat. Closed while there is none. */
export function useRoom(room: Here["room"], signedInAs: string | null): RoomState & { say: (text: string) => boolean } {
  const [state, setState] = useState<RoomState>(CLOSED_ROOM);
  const connection = useRef<RoomConnection | null>(null);
  const { url, sid, hidden } = room ?? {};
  useEffect(() => {
    setState(CLOSED_ROOM);
    if (!url || !sid) return;
    const c = connectRoom({ url, sid, hidden: hidden === true }, setState);
    connection.current = c;
    return () => {
      connection.current = null;
      c.close();
    };
  }, [url, sid, hidden, signedInAs]);
  const say = useCallback((text: string) => connection.current?.say(text) ?? false, []);
  return { ...state, say };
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
  /** User-facing error from the last friends or feed refresh, or null. */
  error: string | null;
};

/**
 * The popup's single friends list, built from `friendsStore` + `feedStore` and
 * refreshed when it appears. `looking` is for the screen that lists them: it
 * asks again even if the popup itself just did. Nothing polls.
 */
export function useFriendsWithPresence(looking = false): FriendsWithPresence {
  const active = useAccount().status === "active";
  const friends = useFriends();
  const feed = useFeed();
  useEffect(() => {
    if (active) void refreshSocial(looking).catch(() => undefined);
  }, [active, looking]);
  const rows = useMemo(
    () => (active ? mergeFriendsWithFeed(friends.data?.friends ?? [], feed.feed?.entries ?? []) : []),
    [active, friends.data, feed.feed],
  );
  return {
    rows,
    error: friends.error ?? feed.error,
  };
}
