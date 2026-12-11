import { FEEDBACK_MAX_LENGTH, type FeedEntryV2, type FeedResponse, type UserPreview } from "@jamful/shared";

export function emptyFeed(): FeedResponse {
  return { entries: [], pending_requests: 0 };
}

/** Defensive parse of a cached or fetched FeedResponse. Drops malformed entries. */
export function coerceFeedResponse(raw: unknown): FeedResponse | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  if (!Array.isArray(v.entries)) return null;
  const entries: FeedEntryV2[] = [];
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
      typeof game.name !== "string" ||
      typeof x.session_id !== "string"
    ) {
      continue;
    }
    entries.push({
      friend: {
        id: friend.id,
        username: friend.username,
        avatar_url: typeof friend.avatar_url === "string" && friend.avatar_url ? friend.avatar_url : null,
        x_username: typeof friend.x_username === "string" && friend.x_username ? friend.x_username : null,
      },
      game: {
        url: game.url,
        name: game.name,
        icon_url: typeof game.icon_url === "string" && game.icon_url ? game.icon_url : null,
      },
      join_url: typeof x.join_url === "string" && x.join_url ? x.join_url : null,
      session_id: x.session_id,
      started_at: typeof x.started_at === "number" && Number.isFinite(x.started_at) ? x.started_at : 0,
    });
  }
  const pending =
    typeof v.pending_requests === "number" && Number.isFinite(v.pending_requests) && v.pending_requests > 0
      ? Math.floor(v.pending_requests)
      : 0;
  return { entries: sortFeedEntries(entries), pending_requests: pending };
}

/** Stable order for the popup: by username, case-insensitive. */
export function sortFeedEntries(entries: readonly FeedEntryV2[]): FeedEntryV2[] {
  return [...entries].sort((a, b) =>
    a.friend.username.localeCompare(b.friend.username, undefined, { sensitivity: "base" }),
  );
}

/** URL the Play button opens: `join_url` when present, otherwise the game URL. */
export function playUrlForEntry(entry: Pick<FeedEntryV2, "join_url" | "game">): string {
  return entry.join_url ?? entry.game.url;
}

/** A friend with what they are playing right now (null when not playing). */
export type FriendWithPresence = {
  friend: UserPreview;
  /** Their current feed entry, or null. Use `playUrlForEntry(entry)` for the Play button. */
  playing: FeedEntryV2 | null;
};

/**
 * One list of friends for the popup: friends currently playing first, then the
 * rest, each group sorted by username (case-insensitive). Feed entries for
 * friends missing from a stale friends list are still included as playing.
 * If a friend has several entries, the most recently started one is used.
 */
export function mergeFriendsWithFeed(
  friends: readonly UserPreview[],
  entries: readonly FeedEntryV2[],
): FriendWithPresence[] {
  const byFriend = new Map<string, FeedEntryV2>();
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
  const name = (r: FriendWithPresence) => r.friend.username;
  return rows.sort(
    (a, b) =>
      Number(b.playing != null) - Number(a.playing != null) ||
      name(a).localeCompare(name(b), undefined, { sensitivity: "base" }),
  );
}

/**
 * Trim feedback text and check its length (1 to `FEEDBACK_MAX_LENGTH`
 * characters; line breaks kept). Returns the text to send, or null if invalid.
 */
export function normalizeFeedbackText(raw: string): string | null {
  if (typeof raw !== "string") return null;
  const text = raw.trim();
  if (!text || text.length > FEEDBACK_MAX_LENGTH) return null;
  return text;
}
