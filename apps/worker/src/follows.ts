import { MAX_FOLLOWING, PEOPLE_PAGE, type FollowsResponse, type RelationResponse, type UserPreview } from "@jamful/shared";
import { personChanged } from "./atproto/changes";
import { getFeed } from "./feed";
import { areFriends, hasBlocked } from "./friends";
import { ApiError } from "./http";
import { getUserByUsername, pageOfPeople, previewColumns, toPreview, type PreviewRow, type UserRow } from "./users";

/**
 * Following is one way and needs no approval. See "Who sees what" in docs/DESIGN.md.
 *
 * Someone who was blocked is not told: whom they follow stays the same for them, in
 * `hidden_follows`, and following again seems to work.
 */

export async function listFollows(db: D1Database, userId: string, after: string, words = ""): Promise<FollowsResponse> {
  const following = await db
    .prepare(
      `SELECT ${previewColumns("u")} FROM users u WHERE u.id IN (
        SELECT followed_user_id FROM follows WHERE follower_user_id = ?1
        UNION SELECT followed_user_id FROM hidden_follows WHERE follower_user_id = ?1)
        AND u.username_norm > ?2 AND (?4 = '' OR instr(u.username_norm, ?4) > 0)
      ORDER BY u.username_norm LIMIT ?3`,
    )
    .bind(userId, after, PEOPLE_PAGE + 1, words)
    .all<PreviewRow>();
  const { people, next } = pageOfPeople(following.results);
  return { following: people, next };
}

/** As the follower sees it: a hidden follow counts. */
export async function isFollowing(db: D1Database, followerId: string, followedId: string): Promise<boolean> {
  const row = await db
    .prepare(
      `SELECT 1 AS x FROM follows WHERE follower_user_id = ?1 AND followed_user_id = ?2
      UNION ALL SELECT 1 FROM hidden_follows WHERE follower_user_id = ?1 AND followed_user_id = ?2 LIMIT 1`,
    )
    .bind(followerId, followedId)
    .first();
  return Boolean(row);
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
    return toPreview(target);
  }
  await db.batch([
    db.prepare(`INSERT OR IGNORE INTO follows (follower_user_id, followed_user_id, created_at) VALUES (?, ?, ?)`)
      .bind(user.id, target.id, Date.now()),
    ...personChanged(db, "follow", user.id, target.id),
  ]);
  return toPreview(target);
}

export async function unfollow(db: D1Database, followerId: string, followedId: string): Promise<void> {
  await db.batch([
    db.prepare(`DELETE FROM follows WHERE follower_user_id = ? AND followed_user_id = ?`).bind(followerId, followedId),
    db.prepare(`DELETE FROM hidden_follows WHERE follower_user_id = ? AND followed_user_id = ?`).bind(followerId, followedId),
    ...personChanged(db, "follow", followerId, followedId),
  ]);
}

export async function relationTo(db: D1Database, userId: string, username: string): Promise<RelationResponse> {
  const them = await getUserByUsername(db, username);
  if (!them) throw new ApiError("user_not_found", "No one has that username.");
  const [friend, following, feed] = await Promise.all([
    areFriends(db, userId, them.id),
    isFollowing(db, userId, them.id),
    getFeed(db, userId, them.id),
  ]);
  return { friend, following, playing: feed.entries[0]?.game ?? null };
}
