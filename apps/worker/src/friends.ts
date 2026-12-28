import { PEOPLE_PAGE, type BlocksResponse, type FriendsResponse } from "@jamful/shared";
import { friendshipChanged, personChanged } from "./atproto/changes";
import { ApiError } from "./http";
import { getUserById, pageOfPeople, previewColumns, toPreview, type PreviewRow, type UserRow } from "./users";

export async function areFriends(db: D1Database, a: string, b: string): Promise<boolean> {
  const row = await db
    .prepare(`SELECT 1 AS x FROM friendships WHERE user_id = ? AND friend_user_id = ?`)
    .bind(a, b)
    .first();
  return Boolean(row);
}

/** True if either user blocked the other. */
export async function blockedEitherWay(db: D1Database, a: string, b: string): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1 AS x FROM blocks
      WHERE (blocker_user_id = ? AND blocked_user_id = ?) OR (blocker_user_id = ? AND blocked_user_id = ?)`,
    )
    .bind(a, b, b, a)
    .first();
  return Boolean(row);
}

export async function hasBlocked(db: D1Database, blocker: string, blocked: string): Promise<boolean> {
  const row = await db
    .prepare(`SELECT 1 AS x FROM blocks WHERE blocker_user_id = ? AND blocked_user_id = ?`)
    .bind(blocker, blocked)
    .first();
  return Boolean(row);
}

export async function makeFriends(db: D1Database, a: string, b: string): Promise<void> {
  const now = Date.now();
  const row = db.prepare(`INSERT OR IGNORE INTO friendships (user_id, friend_user_id, created_at) VALUES (?, ?, ?)`);
  await db.batch([row.bind(a, b, now), row.bind(b, a, now), ...friendshipChanged(db, a, b)]);
}

export async function listFriends(db: D1Database, userId: string, after: string, words = ""): Promise<FriendsResponse> {
  const rows = await db
    .prepare(
      `SELECT ${previewColumns("u")}
      FROM friendships f JOIN users u ON u.id = f.friend_user_id
      WHERE f.user_id = ?1 AND u.username_norm > ?2 AND (?4 = '' OR instr(u.username_norm, ?4) > 0)
      ORDER BY u.username_norm LIMIT ?3`,
    )
    .bind(userId, after, PEOPLE_PAGE + 1, words)
    .all<PreviewRow>();
  const { people, next } = pageOfPeople(rows.results);
  return { friends: people, next };
}

export async function removeFriend(db: D1Database, user: UserRow, friendId: string): Promise<void> {
  await db.batch([
    db.prepare(
      `DELETE FROM friendships
      WHERE (user_id = ? AND friend_user_id = ?) OR (user_id = ? AND friend_user_id = ?)`,
    ).bind(user.id, friendId, friendId, user.id),
    ...friendshipChanged(db, user.id, friendId),
  ]);
}

export async function listBlocks(db: D1Database, userId: string): Promise<BlocksResponse> {
  const rows = await db
    .prepare(
      `SELECT ${previewColumns("u")}
      FROM blocks b JOIN users u ON u.id = b.blocked_user_id
      WHERE b.blocker_user_id = ?
      ORDER BY b.created_at DESC`,
    )
    .bind(userId)
    .all<PreviewRow>();
  return { blocked: rows.results.map(toPreview) };
}

/**
 * Blocks a user. Friendship and follows are removed both ways. The blocked user still sees their
 * follow, now hidden, so the block isn't revealed. No app has a button for this now.
 */
export async function blockUser(db: D1Database, user: UserRow, targetId: string): Promise<void> {
  if (targetId === user.id) throw new ApiError("cannot_add_self", "You can't block yourself.");
  const target = await getUserById(db, targetId);
  if (!target) throw new ApiError("user_not_found", "That user doesn't exist.");
  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO blocks (blocker_user_id, blocked_user_id, created_at) VALUES (?, ?, ?)`)
      .bind(user.id, targetId, Date.now()),
    db.prepare(
      `DELETE FROM friendships
      WHERE (user_id = ? AND friend_user_id = ?) OR (user_id = ? AND friend_user_id = ?)`,
    ).bind(user.id, targetId, targetId, user.id),
    db.prepare(
      `INSERT OR IGNORE INTO hidden_follows (follower_user_id, followed_user_id, created_at)
      SELECT follower_user_id, followed_user_id, created_at FROM follows WHERE follower_user_id = ? AND followed_user_id = ?`,
    ).bind(targetId, user.id),
    db.prepare(`DELETE FROM hidden_follows WHERE follower_user_id = ? AND followed_user_id = ?`).bind(user.id, targetId),
    db.prepare(
      `DELETE FROM follows
      WHERE (follower_user_id = ? AND followed_user_id = ?) OR (follower_user_id = ? AND followed_user_id = ?)`,
    ).bind(user.id, targetId, targetId, user.id),
    ...friendshipChanged(db, user.id, targetId),
    ...personChanged(db, "follow", user.id, targetId),
    ...personChanged(db, "follow", targetId, user.id),
  ]);
}

export async function unblockUser(db: D1Database, user: UserRow, targetId: string): Promise<void> {
  await db.batch([
    db.prepare(`DELETE FROM blocks WHERE blocker_user_id = ? AND blocked_user_id = ?`).bind(user.id, targetId),
    db.prepare(
      `INSERT OR IGNORE INTO follows (follower_user_id, followed_user_id, created_at)
      SELECT follower_user_id, followed_user_id, created_at FROM hidden_follows WHERE follower_user_id = ? AND followed_user_id = ?`,
    ).bind(targetId, user.id),
    db.prepare(`DELETE FROM hidden_follows WHERE follower_user_id = ? AND followed_user_id = ?`).bind(targetId, user.id),
    ...personChanged(db, "follow", targetId, user.id),
  ]);
}
