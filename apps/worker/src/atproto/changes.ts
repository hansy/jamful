/**
 * Statements that note what has to reach AT Protocol. Put them in the same
 * `db.batch` as the change itself, after it, so neither happens alone.
 */

/** People who haven't picked a username get their account later, so the name is only made once. */
const UNNAMED_DELAY_MS = 60 * 60 * 1000;

/** Marks a user's account as having work to do, making the row if they have signed up. */
export function wake(db: D1Database, userId: string, now = Date.now()): D1PreparedStatement {
  return db
    .prepare(
      `INSERT INTO atproto_accounts (user_id, next_sync_at)
      SELECT id, ? + CASE WHEN username_is_generated = 1 THEN ${UNNAMED_DELAY_MS} ELSE 0 END
      FROM users
      WHERE id = ? AND (email_hash IS NOT NULL OR x_user_id IS NOT NULL OR google_user_id IS NOT NULL
        OR atproto_did IS NOT NULL)
      ON CONFLICT(user_id) DO UPDATE SET next_sync_at = CASE
        WHEN did IS NOT NULL THEN ?
        ELSE MIN(COALESCE(next_sync_at, excluded.next_sync_at), excluded.next_sync_at)
      END`,
    )
    .bind(now, userId, now);
}

const MARK = `ON CONFLICT(user_id, kind, key) DO UPDATE SET version = version + 1`;

export function savedChanged(db: D1Database, userId: string, keys: string[]): D1PreparedStatement[] {
  return [
    wake(db, userId),
    db
      .prepare(
        `INSERT INTO atproto_dirty (user_id, kind, key)
        SELECT a.user_id, 'saved', k.value FROM atproto_accounts a, json_each(?) k
        WHERE a.user_id = ? AND a.did IS NOT NULL ${MARK}`,
      )
      .bind(JSON.stringify(keys), userId),
  ];
}

/** Games about to be curated, or no longer. Run it while their rows still have a `curated_key`. */
export function curatedChanged(db: D1Database, userId: string, keys: string[]): D1PreparedStatement[] {
  return [
    wake(db, userId),
    db
      .prepare(
        `INSERT INTO atproto_dirty (user_id, kind, key)
        SELECT a.user_id, 'curated', g.curated_key FROM atproto_accounts a
        JOIN saved_games g ON g.user_id = a.user_id AND g.curated_key IS NOT NULL
        WHERE a.user_id = ? AND a.did IS NOT NULL AND g.key IN (SELECT value FROM json_each(?)) ${MARK}`,
      )
      .bind(userId, JSON.stringify(keys)),
  ];
}

/** `userId` started or stopped following, or being friends with, `subjectId`. */
export function personChanged(
  db: D1Database,
  kind: "friend" | "follow",
  userId: string,
  subjectId: string,
): D1PreparedStatement[] {
  return [
    // Records name the other person by DID, so they need an account too.
    wake(db, userId),
    wake(db, subjectId),
    db
      .prepare(
        `INSERT INTO atproto_dirty (user_id, kind, key)
        SELECT a.user_id, ?, s.did FROM atproto_accounts a JOIN atproto_accounts s ON s.user_id = ?
        WHERE a.user_id = ? AND a.did IS NOT NULL AND s.did IS NOT NULL ${MARK}`,
      )
      .bind(kind, subjectId, userId),
  ];
}

export function friendshipChanged(db: D1Database, a: string, b: string): D1PreparedStatement[] {
  return [...personChanged(db, "friend", a, b), ...personChanged(db, "friend", b, a)];
}

/** Everyone's records that name this user. Used when their DID appears or goes away. */
function recordsNaming(db: D1Database, userId: string): D1PreparedStatement[] {
  const now = Date.now();
  const mark = (kind: string, table: string, owner: string, subject: string) =>
    db
      .prepare(
        `INSERT INTO atproto_dirty (user_id, kind, key)
        SELECT a.user_id, '${kind}', s.did
        FROM ${table} t
        JOIN atproto_accounts a ON a.user_id = t.${owner} AND a.did IS NOT NULL
        JOIN atproto_accounts s ON s.user_id = t.${subject} AND s.did IS NOT NULL
        WHERE t.${subject} = ? ${MARK}`,
      )
      .bind(userId);
  return [
    mark("follow", "follows", "follower_user_id", "followed_user_id"),
    mark("friend", "friendships", "user_id", "friend_user_id"),
    db
      .prepare(
        `UPDATE atproto_accounts SET next_sync_at = ? WHERE did IS NOT NULL AND user_id IN (
          SELECT follower_user_id FROM follows WHERE followed_user_id = ?
          UNION SELECT user_id FROM friendships WHERE friend_user_id = ?)`,
      )
      .bind(now, userId, userId),
  ];
}

/** Everything the user's account should hold, plus everyone else's records about them. */
export function accountCreated(db: D1Database, userId: string): D1PreparedStatement[] {
  const own = (kind: string, table: string, owner: string, subject: string) =>
    db
      .prepare(
        `INSERT INTO atproto_dirty (user_id, kind, key)
        SELECT t.${owner}, '${kind}', s.did FROM ${table} t
        JOIN atproto_accounts a ON a.user_id = t.${owner}
        JOIN atproto_accounts s ON s.user_id = t.${subject} AND s.did IS NOT NULL
        WHERE t.${owner} = ? ${MARK}`,
      )
      .bind(userId);
  return [
    db
      .prepare(
        `INSERT INTO atproto_dirty (user_id, kind, key)
        SELECT g.user_id, 'saved', g.key FROM saved_games g
        JOIN atproto_accounts a ON a.user_id = g.user_id WHERE g.user_id = ? ${MARK}`,
      )
      .bind(userId),
    db
      .prepare(
        `INSERT INTO atproto_dirty (user_id, kind, key)
        SELECT g.user_id, 'curated', g.curated_key FROM saved_games g
        JOIN atproto_accounts a ON a.user_id = g.user_id
        WHERE g.user_id = ? AND g.curated_key IS NOT NULL ${MARK}`,
      )
      .bind(userId),
    own("follow", "follows", "follower_user_id", "followed_user_id"),
    own("friend", "friendships", "user_id", "friend_user_id"),
    ...recordsNaming(db, userId),
  ];
}

/** The user is about to lose this account: they are leaving, or moving to another. Run first in the batch. */
export function accountRemoved(db: D1Database, userId: string): D1PreparedStatement[] {
  return [
    ...recordsNaming(db, userId),
    db
      .prepare(
        `INSERT OR REPLACE INTO atproto_deletions (did, user_id, session_enc, curated_keys, next_attempt_at)
        SELECT a.did, a.user_id, IIF(u.atproto_did IS NULL, NULL, a.session_enc),
          (SELECT json_group_array(key) FROM (
            SELECT curated_key AS key FROM saved_games WHERE user_id = a.user_id AND curated_key IS NOT NULL
            UNION SELECT key FROM atproto_dirty WHERE user_id = a.user_id AND kind = 'curated')),
          ?
        FROM atproto_accounts a JOIN users u ON u.id = a.user_id
        -- Nothing can be done in someone's own account once it has stopped letting Jamful in.
        WHERE a.user_id = ? AND a.did IS NOT NULL AND (u.atproto_did IS NULL OR a.session_enc IS NOT NULL)`,
      )
      .bind(Date.now(), userId),
  ];
}
