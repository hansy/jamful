import { PRESENCE_LEASE_MS, type FeedEntryV2, type FeedGame, type FeedResponse } from "@jamful/shared";
import { publicId } from "./public-id";
import { previewColumns, toPreview, type PreviewRow } from "./users";

type FeedRow = PreviewRow & {
  session_id: string;
  url: string;
  title: string | null;
  cover: string | null;
  join_url: string | null;
  started_at: number;
};

/** Named by the page title, else the hostname. */
function feedGame({ url, title, cover }: FeedRow): FeedGame {
  let hostname = url;
  try {
    hostname = new URL(url).hostname;
  } catch {
    // keep url
  }
  return { url, name: title || hostname, cover };
}

/** Friends currently playing, or only `friendId`. Friendships are mutual rows, so this is friends-only by construction. */
export async function getFeed(db: D1Database, userId: string, friendId: string | null = null): Promise<FeedResponse> {
  const rows = await db
    .prepare(
      `SELECT ${previewColumns("u")},
        p.session_id AS session_id, p.url AS url, p.title AS title, g.cover AS cover,
        p.join_url AS join_url, p.started_at AS started_at
      FROM friendships f
      JOIN presence_current p ON p.user_id = f.friend_user_id
      JOIN users u ON u.id = f.friend_user_id
      LEFT JOIN games g ON g.url = p.url
      WHERE f.user_id = ?1 AND p.last_seen_at > ?2 AND (?3 IS NULL OR f.friend_user_id = ?3)
      ORDER BY p.started_at DESC`,
    )
    .bind(userId, Date.now() - PRESENCE_LEASE_MS, friendId)
    .all<FeedRow>();
  const entries: FeedEntryV2[] = await Promise.all(rows.results.map(async (row) => ({
    friend: toPreview(row),
    game: feedGame(row),
    join_url: row.join_url || null,
    // The stored value is the visit's `sid`, which friends must not get.
    session_id: await publicId(row.session_id),
    started_at: row.started_at,
  })));
  return { entries };
}
