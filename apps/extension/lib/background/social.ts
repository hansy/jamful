/** Friends and what they are playing, fetched when someone looks (background only). */
import { coerceFeedResponse } from "@jamful/extension-core";
import { userFriendlyError } from "../user-facing-errors";
import type { FeedCache, FriendsCache } from "../state";
import { apiClient } from "./api";
import { getFeedCache, getFriendsCache, getToken, setFeedCache, setFriendsCache } from "./storage";

/** Opening the popup again within this time reuses what is there. */
const FRESH_MS = 30_000;
/** The same for the friends screen: long enough for one opening of it, no more. */
export const LOOKING_FRESH_MS = 2_000;

let inFlight: Promise<void> | null = null;

/** Loads friends unless that was done less than `freshMs` ago. 0 always loads. */
export function refreshSocial(freshMs = FRESH_MS): Promise<void> {
  if (inFlight) return freshMs === 0 ? inFlight.then(() => refreshSocial(0)) : inFlight;
  inFlight = (async () => {
    const [feed, friends] = await Promise.all([getFeedCache(), getFriendsCache()]);
    if (!(await getToken())) return;
    if (friends.fetchedAt != null && Date.now() - friends.fetchedAt < freshMs) return;
    const [nextFeed, nextFriends] = await Promise.all([loadFeed(feed), loadFriends(friends)]);
    // The session may have ended (401) while fetching.
    if (await getToken()) await Promise.all([setFeedCache(nextFeed), setFriendsCache(nextFriends)]);
  })().finally(() => {
    inFlight = null;
  });
  return inFlight;
}

async function loadFeed(existing: FeedCache): Promise<FeedCache> {
  try {
    const feed = coerceFeedResponse(await apiClient().getFeed()) ?? { entries: [], pending_requests: 0 };
    return { feed, fetchedAt: Date.now(), error: null };
  } catch (error) {
    return { ...existing, error: userFriendlyError(error, "Couldn't load friends. Try again.") };
  }
}

async function loadFriends(existing: FriendsCache): Promise<FriendsCache> {
  try {
    return { data: await apiClient().getFriends(), fetchedAt: Date.now(), error: null };
  } catch (error) {
    return { ...existing, error: userFriendlyError(error, "Couldn't load friends. Try again.") };
  }
}
