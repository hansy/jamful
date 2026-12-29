import { ANONYMOUS_TOKEN_TTL_SEC } from "./auth-jwt";
import { RATE_LIMITS_KEPT_MS } from "./rate-limit";
import { IS_ANONYMOUS } from "./users";

const DAY_MS = 24 * 60 * 60 * 1000;
/** An anonymous account with nothing in it goes when its browser has not been heard from for this long. */
const EMPTY_KEPT_MS = 30 * DAY_MS;
/** Any other goes when the last token for it no longer works. The day is because `last_login_at` is not exact. */
const UNREACHABLE_AFTER_MS = ANONYMOUS_TOKEN_TTL_SEC * 1000 + DAY_MS;
/** At a time, so that no statement takes long. What a day leaves over waits for the next. */
const BATCH = 1000;
const BATCHES = 20;

/** Sign-ins that ended or were given up. Both hold an email address, so they don't wait for the next one. */
export async function removeOldSignIns(db: D1Database, now = Date.now()): Promise<void> {
  await db.batch([
    // A code stays for as long again, to say that it expired rather than that it is wrong.
    db.prepare(`DELETE FROM email_codes WHERE created_at + 2 * (expires_at - created_at) < ?`).bind(now),
    db.prepare(`DELETE FROM oauth_flows WHERE expires_at < ?`).bind(now),
  ]);
}

export async function removeOldRateLimits(db: D1Database, now = Date.now()): Promise<void> {
  await db.prepare(`DELETE FROM rate_limits WHERE window_start < ?`).bind(now - RATE_LIMITS_KEPT_MS).run();
}

/** Accounts nobody signed up for and nobody uses. The rest of their rows go with them. */
export async function removeUnusedAccounts(db: D1Database, now = Date.now()): Promise<void> {
  const none = (table: string, ...columns: string[]) =>
    columns.map((column) => `NOT EXISTS (SELECT 1 FROM ${table} WHERE ${column} = users.id)`).join(" AND ");
  const unused = db
    .prepare(
      `DELETE FROM users WHERE id IN (
        SELECT id FROM users WHERE ${IS_ANONYMOUS} AND last_login_at < ?1 AND (
          last_login_at < ?2 OR (
            ${none("friendships", "user_id")}
            AND ${none("saved_games", "user_id")}
            AND ${none("follows", "follower_user_id", "followed_user_id")}
            AND ${none("hidden_follows", "follower_user_id", "followed_user_id")}
            AND ${none("squad_members", "user_id")}
          )
        ) LIMIT ${BATCH}
      ) RETURNING id`,
    )
    .bind(now - EMPTY_KEPT_MS, now - UNREACHABLE_AFTER_MS);
  for (let batch = 0; batch < BATCHES; batch += 1) {
    if ((await unused.all()).results.length < BATCH) return;
  }
}
