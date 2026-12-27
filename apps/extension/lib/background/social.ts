/** Friends, who you follow, and what friends are playing (background only). Fetched when someone looks. */
import { coerceFeedResponse, normalizeUsernameInput, validateLookupUsername } from "@jamful/extension-core";
import type { Relation, UserPreview } from "@jamful/shared";
import { STORAGE_KEYS } from "../storage-keys";
import { userFriendlyError } from "../user-facing-errors";
import type { FeedCache, FriendsCache } from "../state";
import { apiClient } from "./api";
import { BgError, getAccount, getAccountId, getFeedCache, getFriendsCache, getStored, getToken, setStored } from "./storage";

/** Opening the popup again within this time reuses what is there. */
const FRESH_MS = 30_000;
/** The same for the friends screen: long enough for one opening of it, no more. */
export const LOOKING_FRESH_MS = 2_000;

let inFlight: Promise<void> | null = null;

/** Loads friends unless that was done less than `freshMs` ago. 0 always loads. */
export function refreshSocial(freshMs = FRESH_MS): Promise<void> {
  if (inFlight) return freshMs === 0 ? inFlight.then(() => refreshSocial(0)) : inFlight;
  inFlight = (async () => {
    const [feed, friends, account] = await Promise.all([getFeedCache(), getFriendsCache(), getAccountId()]);
    if (!account) return;
    const failed = friends.error ?? feed.error;
    if (!failed && friends.fetchedAt != null && Date.now() - friends.fetchedAt < freshMs) return;
    const [nextFeed, nextFriends] = await Promise.all([loadFeed(feed), loadFriends(friends)]);
    // They may have signed out, or in as someone else, while it was loading.
    if ((await getAccountId()) !== account) return;
    await setStored({ [STORAGE_KEYS.feedCache]: nextFeed, [STORAGE_KEYS.friendsCache]: nextFriends });
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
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
    const [friends, { following }] = await Promise.all([apiClient().getFriends(), apiClient().getFollowing()]);
    return { data: { ...friends, following }, fetchedAt: Date.now(), error: null };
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

/** What you are to someone, as last loaded. */
export async function relationTo(username: string): Promise<Relation> {
  if (!(await getToken())) return NOBODY;
  const name = normalizeUsernameInput(username);
  const [{ me }, { data, error }, { feed }] = await Promise.all([getAccount(), getFriendsCache(), getFeedCache()]);
  const self = me?.username.toLowerCase() === name;
  if (!data && !self) throw new BgError("network_error", error ?? undefined);
  const isThem = (user: UserPreview) => user.username.toLowerCase() === name;
  const friend = data?.friends.some(isThem) ?? false;
  return {
    signed_up: true,
    self,
    friend,
    following: data?.following.some(isThem) ?? false,
    playing: (friend && feed?.entries.find((e) => isThem(e.friend))?.game) || null,
  };
}

/** Someone by exact username. They need not be anyone you know. */
export async function findPerson(raw: string): Promise<{ user: UserPreview; relation: Relation }> {
  const name = validateLookupUsername(raw);
  if (!name.ok) throw new BgError("user_not_found");
  const [{ user }] = await Promise.all([apiClient().getProfile(name.username), refreshSocial()]);
  return { user, relation: await relationTo(user.username) };
}

/** Who has this username, without asking the server when it is someone you know. */
export async function personNamed(username: string): Promise<UserPreview> {
  const name = normalizeUsernameInput(username);
  const { data } = await getFriendsCache();
  const known = data ? [...data.friends, ...data.following] : [];
  return known.find((p) => p.username.toLowerCase() === name) ?? (await apiClient().getProfile(name)).user;
}

/** Do something about someone, then load everyone again. */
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
