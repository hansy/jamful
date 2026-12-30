import { PEOPLE_PAGE, type FriendsResponse } from "@jamful/shared";
import { friendshipChanged } from "./atproto/changes";
import { pageOfPeople, previewColumns, type PreviewRow, type UserRow } from "./users";

export async function areFriends(db: D1Database, a: string, b: string): Promise<boolean> {
  const row = await db
    .prepare(`SELECT 1 AS x FROM friendships WHERE user_id = ? AND friend_user_id = ?`)
    .bind(a, b)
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
