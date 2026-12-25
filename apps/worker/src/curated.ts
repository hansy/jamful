import {
  DISCOVER_MAX_GAMES,
  type DiscoverResponse,
  type Game,
  type ProfileResponse,
  type SharedGame,
  type UserPreview,
} from "@jamful/shared";
import { curatedChanged } from "./atproto/changes";
import { newTid } from "./atproto/tid";
import { matchRegistryGame } from "./games";
import { ApiError } from "./http";
import { normalizeGameUrl } from "./presence";
import { savedKey } from "./saved";
import { canCustomizeUsername, getUserByUsername, previewColumns, toPreview, userPreview, type PreviewRow } from "./users";

/** Saved games are private. Curated ones are the few a player shows everyone. */

const DAY_MS = 24 * 60 * 60 * 1000;

export async function setCurated(
  db: D1Database,
  userId: string,
  rawUrl: string,
  curated: boolean,
  allowInsecureLocal: boolean,
): Promise<void> {
  const url = normalizeGameUrl(rawUrl, { allowInsecureLocal });
  if (!url) throw new ApiError("invalid_request", "url must be an https:// game page.");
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
    .bind(curated ? newTid() : null, curated ? Date.now() : null, userId, key, curated ? 1 : 0);
  const mark = curatedChanged(db, userId, [key]);
  // The mark names the public record, so it has to be made while the row still has its key.
  await db.batch(curated ? [change, ...mark] : [...mark, change]);
}

type GameRow = { url: string; title: string; curated_at: number };

function sharedGame(row: GameRow): SharedGame {
  const known = matchRegistryGame(row.url) as (Game & { genres?: string[]; cover?: string }) | null;
  return {
    url: row.url,
    title: row.title,
    genres: known?.genres ?? [],
    cover: known?.cover ?? null,
    curated_at: row.curated_at,
  };
}

export async function getProfile(db: D1Database, username: string): Promise<ProfileResponse> {
  const user = await getUserByUsername(db, username);
  if (!user || !canCustomizeUsername(user)) throw new ApiError("user_not_found", "No one has that username.");
  const [games, followers] = await db.batch([
    db.prepare(
      `SELECT url, title, curated_at FROM saved_games
      WHERE user_id = ? AND curated_key IS NOT NULL ORDER BY curated_at DESC, key`,
    ).bind(user.id),
    db.prepare(`SELECT COUNT(*) AS n FROM follows WHERE followed_user_id = ?`).bind(user.id),
  ]);
  return {
    user: userPreview(user),
    followers: (followers?.results as { n: number }[])[0]?.n ?? 0,
    games: ((games?.results ?? []) as GameRow[]).map(sharedGame),
  };
}

/**
 * Games curated by friends and people you follow, without any you have saved.
 *
 * Friends and follows take turns, and so do the people within each: everyone's newest game goes in
 * before anyone's second. So nobody busy, and no long following list, crowds out the rest. When one
 * side runs out, the other fills its places. Someone who is both counts as a friend.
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
        UNION ALL SELECT followed_user_id, 0 FROM follows WHERE follower_user_id = ?1
          AND followed_user_id NOT IN (SELECT friend_user_id FROM friendships WHERE user_id = ?1)),
      turns AS (
        SELECT p.friend, g.key, g.curated_at,
          ROW_NUMBER() OVER (PARTITION BY p.id ORDER BY g.curated_at DESC, g.key) AS turn
        FROM people p JOIN saved_games g ON g.user_id = p.id AND g.curated_key IS NOT NULL
        WHERE g.curated_at < ?2
          AND NOT EXISTS (SELECT 1 FROM saved_games mine WHERE mine.user_id = ?1 AND mine.key = g.key)),
      places AS (
        SELECT friend, key, MAX(curated_at) AS newest,
          ROW_NUMBER() OVER (PARTITION BY friend ORDER BY MIN(turn), MAX(curated_at) DESC, key) AS place
        FROM turns GROUP BY friend, key),
      picks AS (
        SELECT key, MAX(newest) AS newest FROM places
        GROUP BY key ORDER BY MIN(place), MAX(friend) DESC, key LIMIT ${DISCOVER_MAX_GAMES})
      SELECT g.key, g.url, g.title, g.curated_at, ${previewColumns("u")}
      FROM picks k CROSS JOIN people p
      JOIN saved_games g ON g.user_id = p.id AND g.key = k.key AND g.curated_key IS NOT NULL AND g.curated_at < ?2
      JOIN users u ON u.id = p.id
      ORDER BY k.newest DESC, k.key, g.curated_at DESC`,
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
