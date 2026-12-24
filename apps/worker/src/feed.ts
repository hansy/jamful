import { PRESENCE_LEASE_MS, type FeedEntryV2, type FeedGame, type FeedResponse } from "@jamful/shared";
import { pendingIncomingCount } from "./friends";
import { matchRegistryGame } from "./games";
import { publicId } from "./public-id";
import { previewColumns, toPreview, type PreviewRow } from "./users";

type FeedRow = PreviewRow & {
  session_id: string;
  url: string;
  title: string | null;
  join_url: string | null;
  started_at: number;
};

/** Registry name and icon (longest URL prefix), else the page title, else the hostname. */
export function feedGame(url: string, title: string | null): FeedGame {
  const game = matchRegistryGame(url);
  if (game) return { url, name: game.name, icon_url: game.icon_url || null };
  let hostname = url;
  try {
    hostname = new URL(url).hostname;
  } catch {
    // keep url
  }
  return { url, name: title || hostname, icon_url: null };
}

/** Friends currently playing. Friendships are mutual rows, so this is friends-only by construction. */
export async function getFeed(db: D1Database, userId: string): Promise<FeedResponse> {
  const rows = await db
    .prepare(
      `SELECT ${previewColumns("u")},
        p.session_id AS session_id, p.url AS url, p.title AS title,
        p.join_url AS join_url, p.started_at AS started_at
      FROM friendships f
      JOIN presence_current p ON p.user_id = f.friend_user_id
      JOIN users u ON u.id = f.friend_user_id
      WHERE f.user_id = ? AND p.last_seen_at > ?
      ORDER BY p.started_at DESC`,
    )
    .bind(userId, Date.now() - PRESENCE_LEASE_MS)
    .all<FeedRow>();
  const entries: FeedEntryV2[] = await Promise.all(rows.results.map(async (row) => ({
    friend: toPreview(row),
    game: feedGame(row.url, row.title),
    join_url: row.join_url || null,
    // The stored value is the visit's `sid`, which friends must not get.
    session_id: await publicId("feed", row.session_id),
    started_at: row.started_at,
  })));
  return { entries, pending_requests: await pendingIncomingCount(db, userId) };
}
