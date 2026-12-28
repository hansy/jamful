/** Friends, who you follow, and what friends are playing (background only). Fetched when someone looks. */
import { coerceFeedResponse, normalizeUsernameInput, validateLookupUsername } from "@jamful/extension-core";
import type { Relation, UserPreview } from "@jamful/shared";
import { STORAGE_KEYS } from "../storage-keys";
import { userFriendlyError } from "../user-facing-errors";
import type { FeedCache, FriendsCache, PeopleList, PeoplePage } from "../state";
import { apiClient } from "./api";
import {
  BgError,
  createQueue,
  getAccount,
  getAccountId,
  getFeedCache,
  getFriendsCache,
  getStored,
  getToken,
  setStored,
} from "./storage";

/** Opening the popup again within this time reuses what is there. */
const FRESH_MS = 30_000;

/** One change to the lists at a time, so that an older answer never undoes a newer one. */
const queue = createQueue();

/** Loads friends, from the start of each list, unless that was done less than `freshMs` ago. 0 always loads. */
export function refreshSocial(freshMs = FRESH_MS): Promise<void> {
  return queue(async () => {
    const [feed, friends, account] = await Promise.all([getFeedCache(), getFriendsCache(), getAccountId()]);
    if (!account) return;
    const failed = friends.error ?? feed.error;
    if (!failed && friends.fetchedAt != null && Date.now() - friends.fetchedAt < freshMs) return;
    const [nextFeed, nextFriends] = await Promise.all([loadFeed(feed), loadFriends(friends)]);
    // They may have signed out, or in as someone else, while it was loading.
    if ((await getAccountId()) !== account) return;
    await setStored({ [STORAGE_KEYS.feedCache]: nextFeed, [STORAGE_KEYS.friendsCache]: nextFriends });
  });
}

/** One page of a list, of those with `words` in their username. */
export async function pageOf(list: PeopleList, after?: string, words?: string): Promise<PeoplePage> {
  if (list === "friends") {
    const { friends, next } = await apiClient().getFriends(after, words);
    return { people: friends, next };
  }
  const { following, next } = await apiClient().getFollowing(after, words);
  return { people: following, next };
}

/** Adds the next page to one of the lists. */
export function loadMorePeople(list: PeopleList): Promise<void> {
  return queue(async () => {
    const [friends, account] = await Promise.all([getFriendsCache(), getAccountId()]);
    const { data } = friends;
    const after = data?.next[list];
    if (!data || !after) return;
    const page = await pageOf(list, after);
    if ((await getAccountId()) !== account) return;
    const next = { ...data, [list]: [...data[list], ...page.people], next: { ...data.next, [list]: page.next } };
    await setStored({ [STORAGE_KEYS.friendsCache]: { ...friends, data: next } });
  });
}

/** Removes someone, then takes them off the list, which stays as far down as it was loaded. */
export async function removing(list: PeopleList, userId: string, action: Promise<unknown>): Promise<void> {
  await action;
  const empty = await queue(async () => {
    const [feed, friends] = await Promise.all([getFeedCache(), getFriendsCache()]);
    const { data } = friends;
    if (!data) return false;
    const left = data[list].filter((person) => person.id !== userId);
    const entries = feed.feed?.entries.filter((entry) => entry.friend.id !== userId);
    await setStored({
      [STORAGE_KEYS.friendsCache]: { ...friends, data: { ...data, [list]: left } },
      ...(list === "friends" && entries ? { [STORAGE_KEYS.feedCache]: { ...feed, feed: { entries } } } : {}),
    });
    return left.length === 0 && data.next[list] != null;
  });
  if (empty) await refreshSocial(0);
}

async function loadFeed(existing: FeedCache): Promise<FeedCache> {
  try {
    const feed = coerceFeedResponse(await apiClient().getFeed()) ?? { entries: [] };
    return { feed, fetchedAt: Date.now(), error: null };
  } catch (error) {
    return { ...existing, error: userFriendlyError(error, "Couldn't load friends. Try again.") };
  }
}

async function loadFriends(existing: FriendsCache): Promise<FriendsCache> {
  try {
    const [{ friends, next }, follows] = await Promise.all([apiClient().getFriends(), apiClient().getFollowing()]);
    const data = { friends, following: follows.following, next: { friends: next, following: follows.next } };
    return { data, fetchedAt: Date.now(), error: null };
  } catch (error) {
    return { ...existing, error: userFriendlyError(error, "Couldn't load friends. Try again.") };
  }
}

export async function hasFriends(): Promise<boolean> {
  return ((await getFriendsCache()).data?.friends.length ?? 0) > 0;
}

const NOBODY: Relation = {
  signed_up: false,
  self: false,
  friend: false,
  following: false,
  playing: null,
};

/** What you are to someone. The server says, since they may be far down a list. */
export async function relationTo(username: string): Promise<Relation> {
  if (!(await getToken())) return NOBODY;
  const name = normalizeUsernameInput(username);
  if ((await getAccount()).me?.username.toLowerCase() === name) return { ...NOBODY, signed_up: true, self: true };
  return { signed_up: true, self: false, ...(await apiClient().getRelation(name)) };
}

/** Someone by exact username. They need not be anyone you know. */
export async function findPerson(raw: string): Promise<{ user: UserPreview; relation: Relation }> {
  const name = validateLookupUsername(raw);
  if (!name.ok) throw new BgError("user_not_found");
  const [{ user }, relation] = await Promise.all([apiClient().getProfile(name.username), relationTo(name.username)]);
  return { user, relation };
}

/** Who has this username, without asking the server when it is someone you know. */
export async function personNamed(username: string): Promise<UserPreview> {
  const name = normalizeUsernameInput(username);
  const { data } = await getFriendsCache();
  const known = data ? [...data.friends, ...data.following] : [];
  return known.find((p) => p.username.toLowerCase() === name) ?? (await apiClient().getProfile(name)).user;
}

/** Add someone, then load everyone again. */
export async function changing<T>(action: Promise<T>): Promise<T> {
  const result = await action;
  await refreshSocial(0);
  return result;
}

/** Your own friend code. It never changes, so it is asked for once. */
export async function getFriendCode(): Promise<string> {
  const known = await getStored(STORAGE_KEYS.friendCode);
  if (typeof known === "string") return known;
  const account = await getAccountId();
  const { code } = await apiClient().getFriendCode();
  if ((await getAccountId()) === account) await setStored({ [STORAGE_KEYS.friendCode]: code });
  return code;
}
