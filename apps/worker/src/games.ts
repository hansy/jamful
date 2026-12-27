import type { GameFacts, RandomGame } from "@jamful/shared";

/**
 * The games Jamful knows (`games`). Only the approved ones come up at random, and only Jamful
 * approves them.
 */

type FactsRow = { genres: string | null; cover: string | null };

/** What is known of a game, from a row LEFT JOINed with `games`. */
export function factsOf(row: FactsRow): GameFacts {
  return { genres: row.genres ? (JSON.parse(row.genres) as string[]) : [], cover: row.cover };
}

const SHUFFLE_MAX = 1_000_000_000;

/**
 * Up to `limit` approved games, without those in `skip`: a run of neighbours from a random place in
 * their shuffled order. However long the list is, it reads little more than it returns.
 */
export async function randomGames(db: D1Database, limit: number, skip: readonly string[] = []): Promise<RandomGame[]> {
  const run = (side: ">=" | "<") => `SELECT * FROM (
    SELECT url, title, genres, cover FROM games
    WHERE status = 'approved' AND shuffle ${side} ?1 AND url NOT IN (SELECT value FROM json_each(?2))
    ORDER BY shuffle LIMIT ?3)`;
  const rows = await db
    .prepare(`${run(">=")} UNION ALL ${run("<")} LIMIT ?3`)
    .bind(Math.floor(Math.random() * SHUFFLE_MAX), JSON.stringify(skip), limit)
    .all<{ url: string; title: string } & FactsRow>();
  return rows.results.map((row) => ({ url: row.url, title: row.title, ...factsOf(row) }));
}
