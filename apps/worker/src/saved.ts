import { SAVED_MAX_BATCH, SAVED_MAX_GAMES, type SavedGame, type SavedGamesResponse } from "@jamful/shared";
import { curatedChanged, savedChanged } from "./atproto/changes";
import { toHex } from "./bytes";
import { ApiError } from "./http";
import { normalizeGameUrl, sanitizeTitle } from "./presence";

/** The same game always gets the same record name. */
export async function savedKey(url: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(url));
  return toHex(new Uint8Array(digest)).slice(0, 32);
}

export async function listSaved(db: D1Database, userId: string): Promise<SavedGamesResponse["games"]> {
  const rows = await db
    .prepare(`SELECT url, title, saved_at, curated_key IS NOT NULL AS curated FROM saved_games
      WHERE user_id = ? ORDER BY saved_at DESC, key`)
    .bind(userId)
    .all<SavedGame & { curated: number }>();
  return rows.results.map((row) => ({ ...row, curated: row.curated === 1 }));
}

function parseGame(raw: unknown, allowInsecureLocal: boolean): SavedGame {
  const { url, title, saved_at } = (raw ?? {}) as Record<string, unknown>;
  const clean = typeof url === "string" ? normalizeGameUrl(url, { allowInsecureLocal }) : null;
  if (!clean) throw new ApiError("invalid_request", "Each game needs an https url.");
  const now = Date.now();
  const at = typeof saved_at === "number" && saved_at > 0 && saved_at <= now ? Math.floor(saved_at) : now;
  return { url: clean, title: sanitizeTitle(title) ?? new URL(clean).hostname, saved_at: at };
}

function batchOf(raw: unknown, name: string): unknown[] {
  if (!Array.isArray(raw) || !raw.length || raw.length > SAVED_MAX_BATCH) {
    throw new ApiError("invalid_request", `${name} must list 1 to ${SAVED_MAX_BATCH} games.`);
  }
  return raw;
}

export async function saveGames(
  db: D1Database,
  userId: string,
  raw: unknown,
  allowInsecureLocal: boolean,
): Promise<void> {
  const games = batchOf(raw, "games").map((game) => parseGame(game, allowInsecureLocal));
  const rows = await Promise.all(games.map(async (game) => ({ key: await savedKey(game.url), ...game })));
  const keys = [...new Set(rows.map((row) => row.key))];
  const count = await db
    .prepare(
      `SELECT COUNT(*) AS n FROM saved_games
      WHERE user_id = ? AND key NOT IN (SELECT value FROM json_each(?))`,
    )
    .bind(userId, JSON.stringify(keys))
    .first<{ n: number }>();
  if ((count?.n ?? 0) + keys.length > SAVED_MAX_GAMES) {
    throw new ApiError("library_full", `You can save up to ${SAVED_MAX_GAMES} games.`);
  }
  await db.batch([
    db
      .prepare(
        `INSERT INTO saved_games (user_id, key, url, title, saved_at)
        SELECT ?, value ->> 'key', value ->> 'url', value ->> 'title', value ->> 'saved_at' FROM json_each(?)
        WHERE true
        ON CONFLICT(user_id, key) DO UPDATE SET
          title = excluded.title, saved_at = MIN(saved_at, excluded.saved_at)`,
      )
      .bind(userId, JSON.stringify(rows)),
    ...savedChanged(db, userId, keys),
  ]);
}

export async function removeSaved(
  db: D1Database,
  userId: string,
  raw: unknown,
  allowInsecureLocal: boolean,
): Promise<void> {
  const urls = batchOf(raw, "urls").map((url) =>
    typeof url === "string" ? normalizeGameUrl(url, { allowInsecureLocal }) : null,
  );
  const keys = await Promise.all(urls.filter((url) => url !== null).map(savedKey));
  if (!keys.length) return;
  await db.batch([
    ...curatedChanged(db, userId, keys),
    db
      .prepare(`DELETE FROM saved_games WHERE user_id = ? AND key IN (SELECT value FROM json_each(?))`)
      .bind(userId, JSON.stringify(keys)),
    ...savedChanged(db, userId, keys),
  ]);
}
