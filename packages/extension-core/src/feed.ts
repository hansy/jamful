import type { FeedEntry, FeedResponse, UserPreview } from "@jamful/shared";
import { cleanCover } from "./likes";

/** As the server orders them, so that a later page always comes after the ones before it. */
function byName(a: string, b: string): number {
  const [x, y] = [a.toLowerCase(), b.toLowerCase()];
  return x < y ? -1 : x > y ? 1 : 0;
}

/** Defensive parse of a cached or fetched FeedResponse. Drops malformed entries. */
export function coerceFeedResponse(raw: unknown): FeedResponse | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  if (!Array.isArray(v.entries)) return null;
  const entries: FeedEntry[] = [];
  for (const e of v.entries) {
    if (!e || typeof e !== "object") continue;
    const x = e as Record<string, unknown>;
    const friend = x.friend as Record<string, unknown> | undefined;
    const game = x.game as Record<string, unknown> | undefined;
    if (
      !friend ||
      !game ||
      typeof friend.id !== "string" ||
      typeof friend.username !== "string" ||
      typeof game.url !== "string" ||
      typeof game.name !== "string"
    ) {
      continue;
    }
    entries.push({
      friend: {
        id: friend.id,
        username: friend.username,
        avatar: typeof friend.avatar === "string" && friend.avatar ? friend.avatar : null,
      },
      game: {
        url: game.url,
        name: game.name,
        cover: cleanCover(game.cover),
      },
      started_at: typeof x.started_at === "number" && Number.isFinite(x.started_at) ? x.started_at : 0,
    });
  }
  return { entries: entries.sort((a, b) => byName(a.friend.username, b.friend.username)) };
}

/** A friend with what they are playing right now (null when not playing). */
export type FriendWithPresence = {
  friend: UserPreview;
  playing: FeedEntry | null;
};

/**
 * One list of friends for the popup: friends currently playing first, then the
 * rest, each group sorted by username (case-insensitive). Feed entries for
 * friends missing from a stale friends list are still included as playing.
 * If a friend has several entries, the most recently started one is used.
 */
export function mergeFriendsWithFeed(
  friends: readonly UserPreview[],
  entries: readonly FeedEntry[],
): FriendWithPresence[] {
  const byFriend = new Map<string, FeedEntry>();
  for (const e of entries) {
    const cur = byFriend.get(e.friend.id);
    if (!cur || e.started_at > cur.started_at) byFriend.set(e.friend.id, e);
  }
  const seen = new Set<string>();
  const rows: FriendWithPresence[] = [];
  for (const f of friends) {
    if (seen.has(f.id)) continue;
    seen.add(f.id);
    rows.push({ friend: f, playing: byFriend.get(f.id) ?? null });
  }
  for (const [id, e] of byFriend) {
    if (!seen.has(id)) rows.push({ friend: e.friend, playing: e });
  }
  return rows.sort(
    (a, b) =>
      Number(b.playing != null) - Number(a.playing != null) || byName(a.friend.username, b.friend.username),
  );
}
