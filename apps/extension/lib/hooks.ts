/**
 * React hooks over the stores in `lib/stores.ts`. Each re-renders when the
 * underlying storage changes (from any extension context).
 */
import { useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { browser } from "wxt/browser";
import { SQUAD_POPUP_MS } from "@jamful/shared";
import { mergeFriendsWithFeed, type FriendWithPresence } from "@jamful/extension-core";
import { getHere, refreshSocial, syncSquad } from "./client";
import { getCoverObjectUrl } from "./covers";
import type { Here } from "./messages";
import type { SquadSnapshot } from "./state";
import {
  accountStore,
  avatarStore,
  emailFlowStore,
  feedStore,
  friendsStore,
  likesStore,
  settingsStore,
  squadStore,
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
/** Your own avatar, packed (`unpackAvatar` in @jamful/avatar). */
export const useOwnAvatar = () => useStore(avatarStore);
export const useSettings = () => useStore(settingsStore);
export const useEmailFlow = () => useStore(emailFlowStore);

/** How often to try again while Jamful can't be reached. */
const RETRY_MS = 5_000;
/** How often to look for an invite while not in a squad. */
const INVITE_LOOK_MS = 10_000;

/**
 * Your squad and any invite, kept up to date while mounted: every two seconds
 * in a squad, every ten outside one. Does nothing signed out. Use it once per page.
 */
export function useSquad(): SquadSnapshot {
  const state = useStore(squadStore);
  const active = useAccount().status === "active";
  const every = state.squad ? SQUAD_POPUP_MS : INVITE_LOOK_MS;
  useEffect(() => {
    if (!active) return;
    let timer: number | undefined;
    let live = true;
    const sync = async () => {
      await syncSquad().catch(() => undefined); // the store has the error
      if (live) timer = window.setTimeout(() => void sync(), every);
    };
    void sync();
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [active, every]);
  return state;
}

/**
 * What the tab under the popup is on; follows the tab as it moves.
 * Null while loading, or when there is no tab.
 */
export function useHere(): Here | null {
  const [here, setHere] = useState<Here | null>(null);
  const likes = useLikes();
  // Which games are saved, not how long they were played.
  const saved = useMemo(() => likes.map((l) => l.id).join(), [likes]);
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
  }, [saved]);
  return here;
}

/** Object URL for a saved game's cover, or null (no cover / loading). */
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
 * asks again even if the popup itself just did. It polls only while that fails,
 * and then nobody is shown as playing.
 */
export function useFriendsWithPresence(looking = false): FriendsWithPresence {
  const active = useAccount().status === "active";
  const friends = useFriends();
  const feed = useFeed();
  // An error from the last time the popup was open says nothing about now.
  const [asked, setAsked] = useState(false);
  const failed = friends.error ?? feed.error;
  const error = active && asked ? failed : null;
  useEffect(() => {
    if (!active) return setAsked(false);
    let live = true;
    void refreshSocial(looking)
      .catch(() => undefined)
      .then(() => live && setAsked(true));
    return () => {
      live = false;
    };
  }, [active, looking]);
  useEffect(() => {
    if (!error) return;
    const again = () => void refreshSocial(looking).catch(() => undefined);
    const timer = window.setInterval(again, RETRY_MS);
    window.addEventListener("online", again);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("online", again);
    };
  }, [error, looking]);
  const rows = useMemo(
    () => (active ? mergeFriendsWithFeed(friends.data?.friends ?? [], error ? [] : (feed.feed?.entries ?? [])) : []),
    [active, friends.data, feed.feed, error],
  );
  return { rows, error };
}
