import { MAX_FOLLOWING, type FollowsResponse, type UserPreview } from "@jamful/shared";
import { personChanged } from "./atproto/changes";
import { hasBlocked } from "./friends";
import { ApiError } from "./http";
import { getUserByUsername, previewColumns, toPreview, userPreview, type PreviewRow, type UserRow } from "./users";

/**
 * Following is one way and needs no approval. See "Who sees what" in docs/DESIGN.md.
 *
 * Someone who was blocked is not told: whom they follow stays the same for them, in
 * `hidden_follows`, and following again seems to work.
 */

export async function listFollows(db: D1Database, userId: string): Promise<FollowsResponse> {
  const following = await db
    .prepare(
      `SELECT ${previewColumns("u")} FROM users u WHERE u.id IN (
        SELECT followed_user_id FROM follows WHERE follower_user_id = ?1
        UNION SELECT followed_user_id FROM hidden_follows WHERE follower_user_id = ?1)
      ORDER BY u.username_norm`,
    )
    .bind(userId)
    .all<PreviewRow>();
  return { following: following.results.map(toPreview) };
}

export async function follow(db: D1Database, user: UserRow, username: string): Promise<UserPreview> {
  const target = await getUserByUsername(db, username);
  if (target?.id === user.id) throw new ApiError("cannot_follow_self", "You can't follow yourself.");
  if (!target) throw new ApiError("user_not_found", "No one has that username.");
  if (await hasBlocked(db, user.id, target.id)) {
    throw new ApiError("invalid_request", "Unblock this person before following them.");
  }
  const count = await db
    .prepare(
      `SELECT (SELECT COUNT(*) FROM follows WHERE follower_user_id = ?1)
        + (SELECT COUNT(*) FROM hidden_follows WHERE follower_user_id = ?1) AS n`,
    )
    .bind(user.id)
    .first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_FOLLOWING) {
    throw new ApiError("too_many_follows", `You can follow up to ${MAX_FOLLOWING} people.`);
  }
  if (await hasBlocked(db, target.id, user.id)) {
    await db
      .prepare(`INSERT OR IGNORE INTO hidden_follows (follower_user_id, followed_user_id, created_at) VALUES (?, ?, ?)`)
      .bind(user.id, target.id, Date.now())
      .run();
    return userPreview(target);
  }
  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO follows (follower_user_id, followed_user_id, created_at) VALUES (?, ?, ?)`)
      .bind(user.id, target.id, Date.now()),
    ...personChanged(db, "follow", user.id, target.id),
  ]);
  return userPreview(target);
}

export async function unfollow(db: D1Database, followerId: string, followedId: string): Promise<void> {
  await db.batch([
    db.prepare(`DELETE FROM follows WHERE follower_user_id = ? AND followed_user_id = ?`).bind(followerId, followedId),
    db.prepare(`DELETE FROM hidden_follows WHERE follower_user_id = ? AND followed_user_id = ?`).bind(followerId, followedId),
    ...personChanged(db, "follow", followerId, followedId),
  ]);
}
