import { PRESENCE_LEASE_MS, type FeedGame, type FeedResponse } from "@jamful/shared";
import { previewColumns, toPreview, type PreviewRow } from "./users";

type FeedRow = PreviewRow & {
  url: string;
  title: string | null;
  cover: string | null;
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
        p.url AS url, p.title AS title, g.cover AS cover, p.started_at AS started_at
      FROM friendships f
      JOIN presence_current p ON p.user_id = f.friend_user_id
      JOIN users u ON u.id = f.friend_user_id
      LEFT JOIN games g ON g.url = p.url
      WHERE f.user_id = ?1 AND p.last_seen_at > ?2 AND (?3 IS NULL OR f.friend_user_id = ?3)
      ORDER BY p.started_at DESC`,
    )
    .bind(userId, Date.now() - PRESENCE_LEASE_MS, friendId)
    .all<FeedRow>();
  const entries = rows.results.map((row) => ({
    friend: toPreview(row),
    game: feedGame(row),
    started_at: row.started_at,
  }));
  return { entries };
}
