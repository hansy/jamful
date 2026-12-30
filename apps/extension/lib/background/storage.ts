/** Typed storage access for the background (the single writer). */
import { browser } from "wxt/browser";
import { STORAGE_KEYS } from "../storage-keys";
import {
  coerceFeedCache,
  coerceFriendsCache,
  coerceSquad,
  coerceStoredAccount,
  emptyFeedCache,
  emptyFriendsCache,
  emptySquad,
  type FeedCache,
  type FriendsCache,
  type SquadSnapshot,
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

export async function isHidden(): Promise<boolean> {
  return (await getAccount()).me?.hidden === true;
}

/** Whose session this is, or null when signed out. */
export async function getAccountId(): Promise<string | null> {
  return (await getToken()) ? ((await getAccount()).me?.id ?? null) : null;
}

export async function getFeedCache(): Promise<FeedCache> {
  return coerceFeedCache(await getStored(STORAGE_KEYS.feedCache));
}

export async function getFriendsCache(): Promise<FriendsCache> {
  return coerceFriendsCache(await getStored(STORAGE_KEYS.friendsCache));
}

export async function getSquad(): Promise<SquadSnapshot> {
  return coerceSquad(await getStored(STORAGE_KEYS.squad));
}

/** Clear friends, and what else is one account's own. */
export async function clearPeople(): Promise<void> {
  await setStored({
    [STORAGE_KEYS.feedCache]: emptyFeedCache(),
    [STORAGE_KEYS.friendsCache]: emptyFriendsCache(),
    [STORAGE_KEYS.friendCode]: null,
    // Only that account's token could deliver them.
    [STORAGE_KEYS.unsentEnds]: [],
  });
}

/** Clear friends and squad, which belong to the account. */
export async function clearSocialState(): Promise<void> {
  await clearPeople();
  await setStored({ [STORAGE_KEYS.squad]: emptySquad(), [STORAGE_KEYS.followedMove]: null });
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

/** Error with an extension error code (`lib/user-facing-errors.ts`). */
export class BgError extends Error {
  readonly code: string;
  constructor(code: string, message?: string) {
    super(message ?? code);
    this.name = "BgError";
    this.code = code;
  }
}
