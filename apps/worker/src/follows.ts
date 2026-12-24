import { MAX_FOLLOWING, type FollowsResponse, type UserPreview } from "@jamful/shared";
import { personChanged } from "./atproto/changes";
import { blockedEitherWay } from "./friends";
import { ApiError } from "./http";
import { getUserByUsername, previewColumns, toPreview, userPreview, type PreviewRow, type UserRow } from "./users";

/** Following is one way and needs no approval. See "Who sees what" in docs/DESIGN.md. */

export async function listFollows(db: D1Database, userId: string): Promise<FollowsResponse> {
  const [following, followers] = await db.batch<PreviewRow>([
    db.prepare(
      `SELECT ${previewColumns("u")} FROM follows f JOIN users u ON u.id = f.followed_user_id
      WHERE f.follower_user_id = ? ORDER BY u.username_norm`,
    ).bind(userId),
    db.prepare(
      `SELECT ${previewColumns("u")} FROM follows f JOIN users u ON u.id = f.follower_user_id
      WHERE f.followed_user_id = ? ORDER BY f.created_at DESC`,
    ).bind(userId),
  ]);
  return {
    following: (following?.results ?? []).map(toPreview),
    followers: (followers?.results ?? []).map(toPreview),
  };
}

export async function follow(db: D1Database, user: UserRow, username: string): Promise<UserPreview> {
  const target = await getUserByUsername(db, username);
  if (target?.id === user.id) throw new ApiError("cannot_follow_self", "You can't follow yourself.");
  if (!target || (await blockedEitherWay(db, user.id, target.id))) {
    throw new ApiError("user_not_found", "No one has that username.");
  }
  const count = await db
    .prepare(`SELECT COUNT(*) AS n FROM follows WHERE follower_user_id = ?`)
    .bind(user.id)
    .first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_FOLLOWING) {
    throw new ApiError("too_many_follows", `You can follow up to ${MAX_FOLLOWING} people.`);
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
    ...personChanged(db, "follow", followerId, followedId),
  ]);
}
