/**
 * Read-only, React-friendly stores over `browser.storage.local`.
 *
 * Each store has `subscribe(listener)` and `getSnapshot()` for
 * `useSyncExternalStore`, plus `load()` which resolves once storage has been
 * read. Snapshots are referentially stable until the underlying keys change.
 * Stores start listening lazily (first subscribe/getSnapshot/load), so importing
 * this module has no side effects.
 */
import { browser } from "wxt/browser";
import type { LikeRecord, PlayState } from "@jamful/extension-core";
import { STORAGE_KEYS } from "./storage-keys";
import {
  accountSnapshot,
  coerceEmailFlow,
  coerceFeedCache,
  coerceFriendsCache,
  coercePlayState,
  coerceMuted,
  coerceVisit,
  coerceStoredAccount,
  coerceStoredLikes,
  emptyFeedCache,
  emptyFriendsCache,
  likesList,
  type AccountSnapshot,
  type EmailFlow,
  type FeedCache,
  type FriendsCache,
  type MutedPerson,
  type Visit,
} from "./state";

export type ReadableStore<T> = {
  subscribe(listener: () => void): () => void;
  getSnapshot(): T;
  /** Resolves with the snapshot once storage has been read at least once. */
  load(): Promise<T>;
  /** False until the first storage read completes. */
  isLoaded(): boolean;
};

export function createStorageStore<T>(
  keys: readonly string[],
  derive: (raw: Record<string, unknown>) => T,
  initial: T,
): ReadableStore<T> {
  let snapshot = initial;
  let loaded = false;
  let started: Promise<T> | null = null;
  const raw: Record<string, unknown> = {};
  const listeners = new Set<() => void>();

  const emit = () => {
    for (const l of listeners) l();
  };

  const start = (): Promise<T> => {
    if (started) return started;
    browser.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      let touched = false;
      for (const k of keys) {
        if (k in changes) {
          raw[k] = changes[k]!.newValue;
          touched = true;
        }
      }
      if (!touched || !loaded) return;
      snapshot = derive(raw);
      emit();
    });
    started = browser.storage.local.get([...keys]).then((values) => {
      for (const k of keys) {
        if (!(k in raw)) raw[k] = (values as Record<string, unknown>)[k];
      }
      snapshot = derive(raw);
      loaded = true;
      emit();
      return snapshot;
    });
    return started;
  };

  return {
    subscribe(listener) {
      listeners.add(listener);
      void start();
      return () => listeners.delete(listener);
    },
    getSnapshot() {
      void start();
      return snapshot;
    },
    load() {
      return start().then(() => snapshot);
    },
    isLoaded() {
      return loaded;
    },
  };
}

/** All likes, most recently liked first. */
export const likesStore: ReadableStore<LikeRecord[]> = createStorageStore(
  [STORAGE_KEYS.likes],
  (r) => likesList(coerceStoredLikes(r[STORAGE_KEYS.likes])),
  [],
);

/** Account status and cached `Me`. */
export const accountStore: ReadableStore<AccountSnapshot> = createStorageStore(
  [STORAGE_KEYS.accessToken, STORAGE_KEYS.account],
  (r) => accountSnapshot(r[STORAGE_KEYS.accessToken], coerceStoredAccount(r[STORAGE_KEYS.account])),
  { status: "none", me: null, sessionExpired: false },
);

/** Friends playing now + pending request count, refreshed by the background. */
export const feedStore: ReadableStore<FeedCache> = createStorageStore(
  [STORAGE_KEYS.feedCache],
  (r) => coerceFeedCache(r[STORAGE_KEYS.feedCache]),
  emptyFeedCache(),
);

/** Friends, incoming and outgoing requests. Refresh with `refreshFriends()`. */
export const friendsStore: ReadableStore<FriendsCache> = createStorageStore(
  [STORAGE_KEYS.friendsCache],
  (r) => coerceFriendsCache(r[STORAGE_KEYS.friendsCache]),
  emptyFriendsCache(),
);

/** The game being visited, or null. Others can see you there once `sentAt` is set. */
export const visitStore: ReadableStore<Visit | null> = createStorageStore(
  [STORAGE_KEYS.visit],
  (r) => coerceVisit(r[STORAGE_KEYS.visit]),
  null,
);

export const mutedStore: ReadableStore<MutedPerson[]> = createStorageStore(
  [STORAGE_KEYS.muted],
  (r) => coerceMuted(r[STORAGE_KEYS.muted]),
  [],
);

/** Local play session (works without an account). `current.likeId` is the game being played. */
export const playStateStore: ReadableStore<PlayState> = createStorageStore(
  [STORAGE_KEYS.playState],
  (r) => coercePlayState(r[STORAGE_KEYS.playState]),
  { current: null, lastEnded: null },
);

export type Settings = {
  /** Invisible mode: presence is never sent. */
  invisible: boolean;
  /** Anonymous daily usage reports (on unless switched off). Change with `setUsageSharing`. */
  usageSharing: boolean;
};

export const settingsStore: ReadableStore<Settings> = createStorageStore(
  [STORAGE_KEYS.presenceInvisible, STORAGE_KEYS.usageSharing],
  (r) => ({
    invisible: r[STORAGE_KEYS.presenceInvisible] === true,
    usageSharing: r[STORAGE_KEYS.usageSharing] !== false,
  }),
  { invisible: false, usageSharing: true },
);

/**
 * Pending email code flow (or null). Note: expiry is evaluated when storage
 * changes; compare `expiresAt` with the clock in the UI for a live countdown.
 */
export const emailFlowStore: ReadableStore<EmailFlow | null> = createStorageStore(
  [STORAGE_KEYS.emailFlow],
  (r) => coerceEmailFlow(r[STORAGE_KEYS.emailFlow]),
  null,
);
