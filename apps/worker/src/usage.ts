import { USAGE_EVENTS, type UsageEventName } from "@jamful/shared";
import { ApiError } from "./http";
import { normalizeGameUrl } from "./presence";

const DAY_MS = 24 * 60 * 60 * 1000;

/** Rows older than this for games Jamful doesn't know are pruned unless the URL got popular. */
const PRUNE_AFTER_DAYS = 45;
/** Such a URL is kept for good once its weekly players in a calendar month add up to this many. */
const PRUNE_KEEP_PLAYERS = 5;

type UsageEvent = { url: string; event: UsageEventName; returning: boolean };

function utcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

const PRIVATE_SUFFIXES = [
  ".local",
  ".localhost",
  ".test",
  ".internal",
  ".lan",
  ".home",
  ".home.arpa",
  ".invalid",
  ".example",
  ".onion",
];

/**
 * True for a host on the public internet. Rejects localhost, IP literals,
 * single-label names and reserved or private-use suffixes, so the counts can
 * never hold a LAN address or an intranet page.
 */
export function isPublicHost(hostname: string): boolean {
  const host = hostname.toLowerCase().replace(/\.$/, "");
  if (!host || host === "localhost") return false;
  // IPv6 literals keep their brackets; the URL parser rewrites every IPv4 form
  // (hex, octal, single number) to dotted decimal.
  if (host.startsWith("[") || /^[\d.]+$/.test(host)) return false;
  if (!host.includes(".")) return false;
  return !PRIVATE_SUFFIXES.some((suffix) => host.endsWith(suffix));
}

/** Normalized public game URL, or null. Insecure local URLs are never allowed here. */
function usageGameUrl(raw: string): string | null {
  if (raw.length > 4096) return null;
  const url = normalizeGameUrl(raw, { allowInsecureLocal: false });
  if (!url) return null;
  return isPublicHost(new URL(url).hostname) ? url : null;
}

/** Validates a `UsageEventRequest`. Null for a private or local address, which is dropped without an error. */
export function parseUsageEvent(body: Record<string, unknown>): UsageEvent | null {
  const event = USAGE_EVENTS.find((name) => name === body.event);
  if (!event) throw new ApiError("invalid_request", "event is not valid.");
  if (typeof body.url !== "string") throw new ApiError("invalid_request", "url must be a string.");
  if (body.returning !== undefined && typeof body.returning !== "boolean") {
    throw new ApiError("invalid_request", "returning must be a boolean.");
  }
  const url = usageGameUrl(body.url);
  return url ? { url, event, returning: event === "play" && body.returning === true } : null;
}

/** Adds it to the game's totals for today. The table's other counters are from before and stay at 0. */
export async function countUsage(db: D1Database, { url, event, returning }: UsageEvent, now = Date.now()): Promise<void> {
  const one = (yes: boolean) => (yes ? 1 : 0);
  await db
    .prepare(
      `INSERT INTO usage_game_daily (day, game_key, weekly_players, returning_players, likes_added, likes_removed)
      VALUES (?, ?, ?, ?, ?, ?)
      ON CONFLICT (day, game_key) DO UPDATE SET
        weekly_players = weekly_players + excluded.weekly_players,
        returning_players = returning_players + excluded.returning_players,
        likes_added = likes_added + excluded.likes_added,
        likes_removed = likes_removed + excluded.likes_removed`,
    )
    .bind(utcDay(now), url, one(event === "play"), one(returning), one(event === "save"), one(event === "remove"))
    .run();
}

/**
 * Deletes rows older than 45 days for games Jamful doesn't know, unless that URL has ever
 * had a calendar month with enough players. Someone can save a
 * private page; its URL should not stay in the stats.
 */
export async function pruneUsage(db: D1Database, now = Date.now()): Promise<void> {
  await db
    .prepare(
      `DELETE FROM usage_game_daily
      WHERE registry_game_id IS NULL
        AND day < ?
        AND game_key NOT IN (SELECT url FROM games)
        AND game_key NOT IN (
          SELECT game_key FROM usage_game_daily
          WHERE registry_game_id IS NULL
          GROUP BY game_key, substr(day, 1, 7)
          HAVING SUM(weekly_players) >= ?
        )`,
    )
    .bind(utcDay(now - PRUNE_AFTER_DAYS * DAY_MS), PRUNE_KEEP_PLAYERS)
    .run();
}
