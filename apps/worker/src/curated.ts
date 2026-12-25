import type { DiscoverResponse, Game, ProfileResponse, SharedGame, UserPreview } from "@jamful/shared";
import { curatedChanged } from "./atproto/changes";
import { newTid } from "./atproto/tid";
import { matchRegistryGame } from "./games";
import { ApiError } from "./http";
import { normalizeGameUrl } from "./presence";
import { savedKey } from "./saved";
import { canCustomizeUsername, getUserByUsername, previewColumns, toPreview, userPreview, type PreviewRow } from "./users";

/** Saved games are private. Curated ones are the few a player shows everyone. */

/** Enough for a page nobody scrolls to the end of, and a cap on what one request can read. */
const DISCOVER_ROWS = 2000;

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
  const rows = await db
    .prepare(
      `SELECT url, title, curated_at FROM saved_games
      WHERE user_id = ? AND curated_key IS NOT NULL ORDER BY curated_at DESC, key`,
    )
    .bind(user.id)
    .all<GameRow>();
  return { user: userPreview(user), games: rows.results.map(sharedGame) };
}

export async function getDiscover(db: D1Database, userId: string): Promise<DiscoverResponse> {
  const rows = await db
    .prepare(
      `WITH people AS (
        SELECT followed_user_id AS id FROM follows WHERE follower_user_id = ?1
        UNION SELECT friend_user_id FROM friendships WHERE user_id = ?1)
      SELECT g.url, g.title, g.curated_at, ${previewColumns("u")}
      FROM people p JOIN saved_games g ON g.user_id = p.id AND g.curated_key IS NOT NULL
      JOIN users u ON u.id = p.id
      ORDER BY g.curated_at DESC LIMIT ${DISCOVER_ROWS}`,
    )
    .bind(userId)
    .all<GameRow & PreviewRow>();
  const games = new Map<string, SharedGame & { people: UserPreview[] }>();
  for (const row of rows.results) {
    const game = games.get(row.url);
    if (game) game.people.push(toPreview(row));
    else games.set(row.url, { ...sharedGame(row), people: [toPreview(row)] });
  }
  return { games: [...games.values()].sort((a, b) => b.people.length - a.people.length) };
}
