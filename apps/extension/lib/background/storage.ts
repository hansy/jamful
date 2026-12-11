/** Typed storage access for the background (the single writer). */
import { browser } from "wxt/browser";
import { STORAGE_KEYS } from "../storage-keys";
import {
  coerceFeedCache,
  coerceFriendsCache,
  coerceSelfPresence,
  coerceStoredAccount,
  emptyFeedCache,
  emptyFriendsCache,
  inactiveSelfPresence,
  type FeedCache,
  type FriendsCache,
  type SelfPresence,
  type StoredAccount,
} from "../state";

export async function getStored(key: string): Promise<unknown> {
  const values = await browser.storage.local.get(key);
  return (values as Record<string, unknown>)[key];
}

export async function setStored(values: Record<string, unknown>): Promise<void> {
  await browser.storage.local.set(values);
}

export async function getToken(): Promise<string | null> {
  const t = await getStored(STORAGE_KEYS.accessToken);
  return typeof t === "string" && t.length > 0 ? t : null;
}

export async function getAccount(): Promise<StoredAccount> {
  return coerceStoredAccount(await getStored(STORAGE_KEYS.account));
}

export async function setAccount(next: StoredAccount): Promise<void> {
  await setStored({ [STORAGE_KEYS.account]: next });
}

export async function isInvisible(): Promise<boolean> {
  return (await getStored(STORAGE_KEYS.presenceInvisible)) === true;
}

export async function getSelfPresence(): Promise<SelfPresence> {
  return coerceSelfPresence(await getStored(STORAGE_KEYS.selfPresence));
}

export async function setSelfPresence(next: SelfPresence): Promise<void> {
  await setStored({ [STORAGE_KEYS.selfPresence]: next });
}

export async function getFeedCache(): Promise<FeedCache> {
  return coerceFeedCache(await getStored(STORAGE_KEYS.feedCache));
}

export async function setFeedCache(next: FeedCache): Promise<void> {
  await setStored({ [STORAGE_KEYS.feedCache]: next });
}

export async function getFriendsCache(): Promise<FriendsCache> {
  return coerceFriendsCache(await getStored(STORAGE_KEYS.friendsCache));
}

export async function setFriendsCache(next: FriendsCache): Promise<void> {
  await setStored({ [STORAGE_KEYS.friendsCache]: next });
}

/** Clear everything tied to the server account (not likes, not settings). */
export async function clearSocialState(): Promise<void> {
  await setStored({
    [STORAGE_KEYS.feedCache]: emptyFeedCache(),
    [STORAGE_KEYS.friendsCache]: emptyFriendsCache(),
    [STORAGE_KEYS.selfPresence]: inactiveSelfPresence(),
  });
}

/** Serialize async work (one at a time, in call order). */
export function createQueue(): <T>(task: () => Promise<T>) => Promise<T> {
  let tail: Promise<unknown> = Promise.resolve();
  return <T>(task: () => Promise<T>): Promise<T> => {
    const run = tail.then(task, task);
    tail = run.catch(() => undefined);
    return run;
  };
}

/** Error with an extension error code (see `BackgroundErrorCode`). */
export class BgError extends Error {
  readonly code: string;
  constructor(code: string, message?: string) {
    super(message ?? code);
    this.name = "BgError";
    this.code = code;
  }
}
