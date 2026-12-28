import {
  DISCOVER_MAX_GAMES,
  PROFILE_PAGE,
  type DiscoverResponse,
  type ProfileResponse,
  type SharedGame,
  type UserPreview,
} from "@jamful/shared";
import { curatedChanged } from "./atproto/changes";
import { newTid } from "./atproto/tid";
import { requireGameUrl } from "./game-url";
import { factsOf } from "./games";
import { ApiError } from "./http";
import { hideVisit, savedKey } from "./saved";
import { getUserByUsername, previewColumns, toPreview, type PreviewRow } from "./users";

/** Saved games are private. Curated ones are the few a player shows everyone. */

const DAY_MS = 24 * 60 * 60 * 1000;

/** `at`: when it was curated, null to take it off the profile. */
export async function setCurated(
  db: D1Database,
  userId: string,
  rawUrl: string,
  at: number | null,
  allowInsecureLocal: boolean,
): Promise<void> {
  const curated = at !== null;
  const url = requireGameUrl(rawUrl, allowInsecureLocal);
  const key = await savedKey(url);
  const row = await db
    .prepare(`SELECT curated_key FROM saved_games WHERE user_id = ? AND key = ?`)
    .bind(userId, key)
    .first<{ curated_key: string | null }>();
  if (!row) throw new ApiError("not_found", "Save the game first.");
  if (curated === (row.curated_key !== null)) return;
  const change = db
    .prepare(
      `UPDATE saved_games SET curated_key = ?, curated_at = ?
      WHERE user_id = ? AND key = ? AND (curated_key IS NULL) = ?`,
    )
    .bind(curated ? newTid() : null, at, userId, key, curated ? 1 : 0);
  const mark = curatedChanged(db, userId, [key]);
  // The mark names the public record, so it has to be made while the row still has its key.
  await db.batch(curated ? [change, ...mark] : [...mark, change, hideVisit(db, userId, [url])]);
}

type GameRow = { key: string; url: string; title: string; curated_at: number; genres: string | null; cover: string | null };

function sharedGame(row: GameRow): SharedGame {
  return { url: row.url, title: row.title, ...factsOf(row), curated_at: row.curated_at };
}

/** `after` is the `next` of the page before: when its last game was curated, and which it is. */
export async function getProfile(db: D1Database, username: string, after: string | null): Promise<ProfileResponse> {
  const from = after === null ? null : /^(\d{1,16})\.([A-Za-z0-9_-]{1,128})$/.exec(after);
  if (after !== null && !from) throw new ApiError("invalid_request", "Unknown page.");
  const user = await getUserByUsername(db, username);
  if (!user) throw new ApiError("user_not_found", "No one has that username.");
  const games = await db
    .prepare(
      `SELECT s.key, s.url, s.title, s.curated_at, k.genres, k.cover
      FROM saved_games s LEFT JOIN games k ON k.url = s.url
      WHERE s.user_id = ?1 AND s.curated_key IS NOT NULL
        AND (?2 IS NULL OR s.curated_at < ?2 OR (s.curated_at = ?2 AND s.key > ?3))
      ORDER BY s.curated_at DESC, s.key LIMIT ?4`,
    )
    .bind(user.id, from ? Number(from[1]) : null, from ? from[2]! : null, PROFILE_PAGE + 1)
    .all<GameRow>();
  const page = games.results.slice(0, PROFILE_PAGE);
  const last = page.at(-1);
  return {
    user: toPreview(user),
    followers: user.follower_count,
    games: page.map(sharedGame),
    next: last && games.results.length > PROFILE_PAGE ? `${last.curated_at}.${last.key}` : null,
  };
}

/**
 * Games curated by friends and people you follow, without any you have saved.
 *
 * Friends and follows take turns, and so do the people within each: everyone's newest game goes in
 * before anyone's second. So nobody busy, and no long following list, crowds out the rest. When one
 * side runs out, the other fills its places. Someone who is both counts as a friend.
 *
 * Nobody's game past their newest `DISCOVER_MAX_GAMES` can make the list, so no more of them are read.
 *
 * Only what was curated before today (UTC) counts, so new games arrive once a day. Working that out
 * when Discover is opened gives the same list as a daily job, and costs nothing for people who don't.
 */
export async function getDiscover(db: D1Database, userId: string, now = Date.now()): Promise<DiscoverResponse> {
  const today = now - (now % DAY_MS);
  const rows = await db
    .prepare(
      `WITH people AS (
        SELECT friend_user_id AS id, 1 AS friend FROM friendships WHERE user_id = ?1
        UNION ALL SELECT followed_user_id, 0 FROM (
            SELECT followed_user_id FROM follows WHERE follower_user_id = ?1
            UNION SELECT followed_user_id FROM hidden_follows WHERE follower_user_id = ?1)
          WHERE followed_user_id NOT IN (SELECT friend_user_id FROM friendships WHERE user_id = ?1)),
      turns AS (
        SELECT p.friend, g.key, g.curated_at,
          ROW_NUMBER() OVER (PARTITION BY p.id ORDER BY g.curated_at DESC, g.key) AS turn
        FROM people p CROSS JOIN saved_games g ON g.user_id = p.id AND g.key IN (
          SELECT key FROM saved_games n
          WHERE n.user_id = p.id AND n.curated_key IS NOT NULL AND n.curated_at < ?2
            AND NOT EXISTS (SELECT 1 FROM saved_games mine WHERE mine.user_id = ?1 AND mine.key = n.key)
          ORDER BY n.curated_at DESC, n.key LIMIT ${DISCOVER_MAX_GAMES})),
      places AS (
        SELECT friend, key,
          ROW_NUMBER() OVER (PARTITION BY friend ORDER BY MIN(turn), MAX(curated_at) DESC, key) AS place
        FROM turns GROUP BY friend, key),
      picks AS (
        SELECT key FROM places
        GROUP BY key ORDER BY MIN(place), MAX(friend) DESC, key LIMIT ${DISCOVER_MAX_GAMES})
      SELECT g.key, g.url, g.title, g.curated_at, known.genres, known.cover, ${previewColumns("u")}
      FROM picks k CROSS JOIN people p
      -- The plus keeps this a lookup by key: the index on curated_at would read all of each person's games.
      CROSS JOIN saved_games g ON g.user_id = p.id AND g.key = k.key AND g.curated_key IS NOT NULL AND +g.curated_at < ?2
      JOIN users u ON u.id = p.id
      LEFT JOIN games known ON known.url = g.url
      ORDER BY MAX(g.curated_at) OVER (PARTITION BY g.key) DESC, g.key, g.curated_at DESC`,
    )
    .bind(userId, today)
    .all<GameRow & PreviewRow & { key: string }>();
  const games = new Map<string, SharedGame & { people: UserPreview[] }>();
  for (const row of rows.results) {
    const game = games.get(row.key);
    if (game) game.people.push(toPreview(row));
    else games.set(row.key, { ...sharedGame(row), people: [toPreview(row)] });
  }
  return { games: [...games.values()] };
}
