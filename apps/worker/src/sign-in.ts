import { MAX_FOLLOWING, SAVED_MAX_GAMES, type SessionResponse } from "@jamful/shared";
import { accountCreated, wake } from "./atproto/changes";
import { codeOf } from "./friend-codes";
import { ApiError } from "./http";
import { sessionResponse } from "./session";
import { settleSquad, squadOf } from "./squads";
import { getUserById, IS_ANONYMOUS, isAnonymous, touchLogin, type UserRow } from "./users";

/** The end of every way of signing in. `user` is the account it led to, `caller` whose token was sent with it. */
export async function signedIn(
  env: Env,
  user: UserRow,
  caller: UserRow | null,
  startedAt: number,
): Promise<SessionResponse> {
  const db = env.JAMFUL_D1;
  const anonymous = caller && isAnonymous(caller) ? caller : null;
  const created = anonymous?.id === user.id || user.created_at >= startedAt;
  if (anonymous && anonymous.id !== user.id) await moveInto(db, anonymous, user);
  await touchLogin(db, user.id);
  await wake(db, user.id).run();
  const now = await getUserById(db, user.id);
  if (!now) throw new ApiError("unauthorized");
  return sessionResponse(env, now, created);
}

/**
 * Someone with an anonymous account signed in to one they already had. What the anonymous one has goes
 * there, and it is deleted. What the account has itself stays as it is. All at once, so that signing in
 * again after a failure finds everything still there.
 */
async function moveInto(db: D1Database, from: UserRow, into: UserRow): Promise<void> {
  const [squadId, code, had, account] = await Promise.all([
    squadOf(db, from.id),
    codeOf(db, from.id),
    db
      .prepare(
        `SELECT (SELECT COUNT(*) FROM saved_games WHERE user_id = ?1) AS saved,
          (SELECT COUNT(*) FROM follows WHERE follower_user_id = ?1)
            + (SELECT COUNT(*) FROM hidden_follows WHERE follower_user_id = ?1) AS following`,
      )
      .bind(into.id)
      .first<{ saved: number; following: number }>(),
    db.prepare(`SELECT did FROM atproto_accounts WHERE user_id = ?`).bind(into.id).first<{ did: string | null }>(),
  ]);
  // Every statement has `?1`, the anonymous account, and `?2`, the one it goes into.
  const move = (sql: string, ...more: unknown[]) => db.prepare(sql).bind(from.id, into.id, ...more);
  /** Someone other than the account itself, with no block between the two. */
  const welcome = (other: string) => `${other} <> ?2 AND NOT EXISTS (SELECT 1 FROM blocks b
    WHERE (b.blocker_user_id = ?2 AND b.blocked_user_id = ${other}) OR (b.blocker_user_id = ${other} AND b.blocked_user_id = ?2))`;

  await db.batch([
    move(
      `INSERT OR IGNORE INTO friendships (user_id, friend_user_id, created_at)
      SELECT ?2, friend_user_id, created_at FROM friendships WHERE user_id = ?1 AND ${welcome("friend_user_id")}
      UNION ALL SELECT user_id, ?2, created_at FROM friendships WHERE friend_user_id = ?1 AND ${welcome("user_id")}`,
    ),
    move(
      `INSERT OR IGNORE INTO follows (follower_user_id, followed_user_id, created_at)
      SELECT ?2, followed_user_id, created_at FROM follows WHERE follower_user_id = ?1 AND ${welcome("followed_user_id")}
      ORDER BY created_at DESC LIMIT ?3`,
      Math.max(0, MAX_FOLLOWING - (had?.following ?? 0)),
    ),
    move(
      `INSERT OR IGNORE INTO follows (follower_user_id, followed_user_id, created_at)
      SELECT follower_user_id, ?2, created_at FROM follows WHERE followed_user_id = ?1 AND ${welcome("follower_user_id")}`,
    ),
    move(
      `INSERT INTO saved_games (user_id, key, url, title, saved_at, curated_key, curated_at)
      SELECT ?2, key, url, title, saved_at, curated_key, curated_at FROM saved_games WHERE user_id = ?1
      ORDER BY saved_at DESC LIMIT ?3
      ON CONFLICT(user_id, key) DO UPDATE SET
        saved_at = MIN(saved_at, excluded.saved_at),
        curated_at = IIF(curated_key IS NULL, excluded.curated_at, curated_at),
        curated_key = COALESCE(curated_key, excluded.curated_key)`,
      Math.max(0, SAVED_MAX_GAMES - (had?.saved ?? 0)),
    ),
    move(`UPDATE OR IGNORE squad_members SET user_id = ?2 WHERE user_id = ?1`),
    move(`UPDATE OR IGNORE squad_invites SET user_id = ?2 WHERE user_id = ?1`),
    move(`UPDATE squad_invites SET from_user_id = ?2 WHERE from_user_id = ?1`),
    db
      .prepare(
        `DELETE FROM squad_invites WHERE user_id = ?1
          AND (from_user_id = ?1 OR squad_id IN (SELECT squad_id FROM squad_members WHERE user_id = ?1))`,
      )
      .bind(into.id),
    move(
      `UPDATE users SET avatar = COALESCE(avatar, (SELECT avatar FROM users WHERE id = ?1)), hidden = MAX(hidden, ?3)
      WHERE id = ?2`,
      from.hidden,
    ),
    // Hidden ends what friends see now, too.
    ...(from.hidden ? [db.prepare(`DELETE FROM presence_current WHERE user_id = ?`).bind(into.id)] : []),
    db.prepare(`DELETE FROM users WHERE id = ? AND ${IS_ANONYMOUS}`).bind(from.id),
    // The code they gave people keeps working, unless the account has one of its own. Free only once that row is gone.
    db
      .prepare(
        `UPDATE users SET friend_code = ?1 WHERE id = ?2 AND friend_code IS NULL
          AND NOT EXISTS (SELECT 1 FROM users WHERE friend_code = ?1)`,
      )
      .bind(code, into.id),
    // What was in the anonymous account has never been in the other one's AT Protocol account.
    ...(account?.did ? [...accountCreated(db, into.id), wake(db, into.id)] : []),
  ]);
  // Being in two squads, they stay in the account's own.
  if (squadId) await settleSquad(db, squadId);
}
