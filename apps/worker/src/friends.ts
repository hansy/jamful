import {
  MAX_PENDING_OUTGOING_REQUESTS,
  type BlocksResponse,
  type FriendRequest,
  type FriendsResponse,
  type SendFriendRequestResponse,
  type UserPreview,
} from "@jamful/shared";
import { friendshipChanged, personChanged } from "./atproto/changes";
import { ApiError } from "./http";
import { getUserById, getUserByUsername, previewColumns, toPreview, type PreviewRow, type UserRow } from "./users";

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

async function hasBlocked(db: D1Database, blocker: string, blocked: string): Promise<boolean> {
  const row = await db
    .prepare(`SELECT 1 AS x FROM blocks WHERE blocker_user_id = ? AND blocked_user_id = ?`)
    .bind(blocker, blocked)
    .first();
  return Boolean(row);
}

/** Statements that make a and b friends and clear pending requests both ways. */
function befriendStatements(db: D1Database, a: string, b: string, now: number): D1PreparedStatement[] {
  return [
    db.prepare(`INSERT OR IGNORE INTO friendships (user_id, friend_user_id, created_at) VALUES (?, ?, ?)`).bind(a, b, now),
    db.prepare(`INSERT OR IGNORE INTO friendships (user_id, friend_user_id, created_at) VALUES (?, ?, ?)`).bind(b, a, now),
    db.prepare(
      `DELETE FROM friend_requests
      WHERE (from_user_id = ? AND to_user_id = ?) OR (from_user_id = ? AND to_user_id = ?)`,
    ).bind(a, b, b, a),
    ...friendshipChanged(db, a, b),
  ];
}

export async function makeFriends(db: D1Database, a: string, b: string): Promise<void> {
  await db.batch(befriendStatements(db, a, b, Date.now()));
}

export async function listFriends(db: D1Database, userId: string): Promise<FriendsResponse> {
  const [friends, incoming, outgoing] = await db.batch<PreviewRow & { created_at: number }>([
    db.prepare(
      `SELECT ${previewColumns("u")}, f.created_at AS created_at
      FROM friendships f JOIN users u ON u.id = f.friend_user_id
      WHERE f.user_id = ?
      ORDER BY u.username_norm`,
    ).bind(userId),
    db.prepare(
      `SELECT ${previewColumns("u")}, r.created_at AS created_at
      FROM friend_requests r JOIN users u ON u.id = r.from_user_id
      WHERE r.to_user_id = ? AND r.hidden = 0
      ORDER BY r.created_at DESC`,
    ).bind(userId),
    db.prepare(
      `SELECT ${previewColumns("u")}, r.created_at AS created_at
      FROM friend_requests r JOIN users u ON u.id = r.to_user_id
      WHERE r.from_user_id = ?
      ORDER BY r.created_at DESC`,
    ).bind(userId),
  ]);
  const toRequest = (row: PreviewRow & { created_at: number }): FriendRequest => ({
    user: toPreview(row),
    created_at: row.created_at,
  });
  return {
    friends: (friends?.results ?? []).map(toPreview),
    incoming: (incoming?.results ?? []).map(toRequest),
    outgoing: (outgoing?.results ?? []).map(toRequest),
  };
}

/**
 * Friend request by exact username.
 *
 * Hidden requests: when the target has blocked the sender or is `invite_only`,
 * the request is stored with `hidden = 1`. The sender sees it exactly like a
 * normal pending request (same `outgoing` entry, cancelable, counts toward the
 * pending cap); the target never sees it and cannot act on it. Declining also
 * turns a request hidden. Unblocking or changing the policy never reveals or
 * accepts a hidden request.
 *
 * Crossed requests: if the target already has a request (hidden or not) to the
 * sender, sending is the sender's consent and both become friends, unless a
 * block exists in either direction.
 */
export async function sendFriendRequest(
  db: D1Database,
  sender: UserRow,
  username: string,
): Promise<SendFriendRequestResponse> {
  const target = await getUserByUsername(db, username);
  if (!target) throw new ApiError("user_not_found", "No one has that username.");
  if (target.id === sender.id) throw new ApiError("cannot_add_self", "You can't add yourself.");
  if (await areFriends(db, sender.id, target.id)) {
    throw new ApiError("already_friends", "You're already friends.");
  }
  if (await hasBlocked(db, sender.id, target.id)) {
    throw new ApiError("invalid_request", "Unblock this person before sending a request.");
  }
  const targetBlockedSender = await hasBlocked(db, target.id, sender.id);

  const now = Date.now();
  const crossed = await db
    .prepare(`SELECT 1 AS x FROM friend_requests WHERE from_user_id = ? AND to_user_id = ?`)
    .bind(target.id, sender.id)
    .first();
  if (crossed && !targetBlockedSender) {
    await db.batch(befriendStatements(db, sender.id, target.id, now));
    return { status: "accepted" };
  }

  // A repeat send is a no-op, whether the earlier request is hidden or not.
  const existing = await db
    .prepare(`SELECT 1 AS x FROM friend_requests WHERE from_user_id = ? AND to_user_id = ?`)
    .bind(sender.id, target.id)
    .first();
  if (existing) return { status: "sent" };

  const pending = await db
    .prepare(`SELECT COUNT(*) AS n FROM friend_requests WHERE from_user_id = ?`)
    .bind(sender.id)
    .first<{ n: number }>();
  if ((pending?.n ?? 0) >= MAX_PENDING_OUTGOING_REQUESTS) {
    throw new ApiError(
      "too_many_pending_requests",
      "You have too many pending requests. Cancel some before sending more.",
    );
  }

  const hidden = targetBlockedSender || target.friend_request_policy === "invite_only" ? 1 : 0;
  await db
    .prepare(
      `INSERT OR IGNORE INTO friend_requests (from_user_id, to_user_id, created_at, hidden) VALUES (?, ?, ?, ?)`,
    )
    .bind(sender.id, target.id, now, hidden)
    .run();
  return { status: "sent" };
}

/** Accepts a visible incoming request. Hidden or missing requests are `not_found`. */
export async function acceptFriendRequest(db: D1Database, user: UserRow, fromUserId: string): Promise<void> {
  const request = await db
    .prepare(`SELECT 1 AS x FROM friend_requests WHERE from_user_id = ? AND to_user_id = ? AND hidden = 0`)
    .bind(fromUserId, user.id)
    .first();
  if (!request) throw new ApiError("not_found", "That friend request no longer exists.");
  await db.batch(befriendStatements(db, user.id, fromUserId, Date.now()));
}

/**
 * Declines silently: the request becomes hidden instead of being deleted, so
 * the sender keeps seeing it as pending. Always `ok`, even if nothing matched.
 */
export async function declineFriendRequest(db: D1Database, user: UserRow, fromUserId: string): Promise<void> {
  await db
    .prepare(`UPDATE friend_requests SET hidden = 1 WHERE from_user_id = ? AND to_user_id = ?`)
    .bind(fromUserId, user.id)
    .run();
}

export async function cancelFriendRequest(db: D1Database, user: UserRow, toUserId: string): Promise<void> {
  await db
    .prepare(`DELETE FROM friend_requests WHERE from_user_id = ? AND to_user_id = ?`)
    .bind(user.id, toUserId)
    .run();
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
 * Blocks a user. Friendship and follows are removed both ways and the blocker's own
 * outgoing request is deleted. The blocked user's pending request to the
 * blocker is kept but made hidden, so their `outgoing` list doesn't change
 * and the block isn't revealed.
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
    db.prepare(`DELETE FROM friend_requests WHERE from_user_id = ? AND to_user_id = ?`).bind(user.id, targetId),
    db.prepare(`UPDATE friend_requests SET hidden = 1 WHERE from_user_id = ? AND to_user_id = ?`).bind(targetId, user.id),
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
  await db
    .prepare(`DELETE FROM blocks WHERE blocker_user_id = ? AND blocked_user_id = ?`)
    .bind(user.id, targetId)
    .run();
}

export async function pendingIncomingCount(db: D1Database, userId: string): Promise<number> {
  const row = await db
    .prepare(`SELECT COUNT(*) AS n FROM friend_requests WHERE to_user_id = ? AND hidden = 0`)
    .bind(userId)
    .first<{ n: number }>();
  return row?.n ?? 0;
}

export type { UserPreview };
