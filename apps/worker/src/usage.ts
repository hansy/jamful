import {
  USAGE_BROWSERS,
  USAGE_COUNT_BUCKETS,
  USAGE_MAX_DAY_AGE_DAYS,
  USAGE_MAX_GAMES,
  USAGE_MAX_SESSIONS,
  USAGE_PLAY_TIME_BUCKETS,
  USAGE_VERSION_PATTERN,
  type UsageBrowser,
  type UsageCountBucket,
  type UsagePlayTimeBucket,
} from "@jamful/shared";
import { matchRegistryGame } from "./games";
import { ApiError } from "./http";
import { normalizeGameUrl } from "./presence";

const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Non-registry game rows older than this are pruned unless the URL got popular.
 * Longer than USAGE_MAX_DAY_AGE_DAYS, so a month's late reports are all in
 * before any of its rows are judged.
 */
const PRUNE_AFTER_DAYS = 45;
/** A non-registry URL is kept for good once a calendar month reaches this many monthly players. */
const PRUNE_KEEP_MONTHLY_PLAYERS = 5;

/** Column per play-time bucket, in `USAGE_PLAY_TIME_BUCKETS` order. */
const TIME_COLUMNS: Record<UsagePlayTimeBucket, string> = {
  "0-5": "time_0_5",
  "5-15": "time_5_15",
  "15-30": "time_15_30",
  "30-60": "time_30_60",
  "60-120": "time_60_120",
  "120+": "time_120_plus",
};

const GAME_COUNTERS = [
  "players",
  "new_players",
  "weekly_players",
  "monthly_players",
  "returning_players",
  "sessions",
  ...USAGE_PLAY_TIME_BUCKETS.map((bucket) => TIME_COLUMNS[bucket]),
  "likes_added",
  "likes_removed",
] as const;

const GAME_COLUMNS = ["day", "game_key", "registry_game_id", ...GAME_COUNTERS];
/** D1 allows at most 100 bound parameters per statement. */
const GAME_ROWS_PER_STATEMENT = Math.floor(100 / GAME_COLUMNS.length);

type GameCounters = Record<(typeof GAME_COUNTERS)[number], number>;

export type UsageGameInput = { gameKey: string; registryGameId: string | null; counters: GameCounters };

export type UsageReportInput = {
  day: string;
  firstThisWeek: boolean;
  firstThisMonth: boolean;
  library: UsageCountBucket;
  tracked: UsageCountBucket;
  browser: UsageBrowser;
  version: string;
  games: UsageGameInput[];
};

function invalid(message: string): never {
  throw new ApiError("invalid_request", message);
}

function requireBoolean(value: unknown, key: string): boolean {
  if (typeof value !== "boolean") invalid(`${key} must be a boolean.`);
  return value;
}

function optionalBoolean(value: unknown, key: string): boolean {
  return value === undefined ? false : requireBoolean(value, key);
}

function requireOneOf<T extends string>(value: unknown, allowed: readonly T[], key: string): T {
  if (typeof value !== "string" || !(allowed as readonly string[]).includes(value)) invalid(`${key} is not valid.`);
  return value as T;
}

function isObject(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}

function utcDay(ms: number): string {
  return new Date(ms).toISOString().slice(0, 10);
}

/** A real calendar date, finished in UTC, at most USAGE_MAX_DAY_AGE_DAYS old. */
function parseDay(value: unknown, now: number): string {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) invalid("day must be YYYY-MM-DD.");
  const ms = Date.parse(`${value}T00:00:00Z`);
  if (Number.isNaN(ms) || utcDay(ms) !== value) invalid("day must be a real date.");
  if (value >= utcDay(now)) invalid("day must be a finished UTC day.");
  if (value < utcDay(now - USAGE_MAX_DAY_AGE_DAYS * DAY_MS)) invalid("day is too old.");
  return value;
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
 * single-label names and reserved or private-use suffixes, so a report can
 * never carry a LAN address or an intranet page.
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

/** Normalized public game URL, or null to drop the entry. Insecure local URLs are never allowed here. */
function usageGameUrl(raw: string): string | null {
  if (raw.length > 4096) return null;
  const url = normalizeGameUrl(raw, { allowInsecureLocal: false });
  if (!url) return null;
  return isPublicHost(new URL(url).hostname) ? url : null;
}

function parseGame(raw: unknown, index: number): UsageGameInput | null {
  const key = `games[${index}]`;
  if (!isObject(raw)) invalid(`${key} must be an object.`);
  if (typeof raw.url !== "string") invalid(`${key}.url must be a string.`);
  const liked = optionalBoolean(raw.liked, `${key}.liked`);
  const unliked = optionalBoolean(raw.unliked, `${key}.unliked`);
  if (liked && unliked) invalid(`${key} cannot be both liked and unliked.`);

  const counters = Object.fromEntries(GAME_COUNTERS.map((column) => [column, 0])) as GameCounters;
  counters.likes_added = liked ? 1 : 0;
  counters.likes_removed = unliked ? 1 : 0;
  let played = false;
  if (raw.play !== undefined) {
    const play = raw.play;
    if (!isObject(play)) invalid(`${key}.play must be an object.`);
    const time = requireOneOf(play.time, USAGE_PLAY_TIME_BUCKETS, `${key}.play.time`);
    const sessions = play.sessions;
    if (typeof sessions !== "number" || !Number.isInteger(sessions) || sessions < 0 || sessions > USAGE_MAX_SESSIONS) {
      invalid(`${key}.play.sessions must be an integer from 0 to ${USAGE_MAX_SESSIONS}.`);
    }
    const firstEver = requireBoolean(play.first_ever, `${key}.play.first_ever`);
    const firstThisWeek = requireBoolean(play.first_this_week, `${key}.play.first_this_week`);
    const firstThisMonth = requireBoolean(play.first_this_month, `${key}.play.first_this_month`);
    const playedLastWeek = requireBoolean(play.played_last_week, `${key}.play.played_last_week`);
    played = true;
    counters.players = 1;
    counters.new_players = firstEver ? 1 : 0;
    counters.weekly_players = firstThisWeek ? 1 : 0;
    counters.monthly_players = firstThisMonth ? 1 : 0;
    counters.returning_players = firstThisWeek && playedLastWeek ? 1 : 0;
    counters.sessions = sessions;
    counters[TIME_COLUMNS[time] as keyof GameCounters] = 1;
  }

  // Shape is valid from here on; anything below drops the entry, not the report.
  if (!played && !liked && !unliked) return null;
  const url = usageGameUrl(raw.url);
  if (!url) return null;
  const registryGameId = matchRegistryGame(url)?.id ?? null;
  return { gameKey: registryGameId ? `registry:${registryGameId}` : url, registryGameId, counters };
}

/**
 * Validates a `UsageReportRequest`. Shape and type errors reject the whole
 * report; private or local game URLs and empty entries are dropped silently.
 * Unknown fields are ignored so newer extensions keep working.
 */
export function parseUsageReport(body: Record<string, unknown>, now = Date.now()): UsageReportInput {
  const day = parseDay(body.day, now);
  const firstThisWeek = requireBoolean(body.first_this_week, "first_this_week");
  const firstThisMonth = requireBoolean(body.first_this_month, "first_this_month");
  const library = requireOneOf(body.library, USAGE_COUNT_BUCKETS, "library");
  const tracked = requireOneOf(body.tracked, USAGE_COUNT_BUCKETS, "tracked");
  const browser = requireOneOf(body.browser, USAGE_BROWSERS, "browser");
  if (typeof body.version !== "string" || !USAGE_VERSION_PATTERN.test(body.version)) invalid("version is not valid.");
  if (!Array.isArray(body.games)) invalid("games must be an array.");
  if (body.games.length > USAGE_MAX_GAMES) invalid(`games can have at most ${USAGE_MAX_GAMES} entries.`);

  const games: UsageGameInput[] = [];
  const seen = new Set<string>();
  body.games.forEach((raw, index) => {
    const game = parseGame(raw, index);
    // Two URLs for the same game (or the same URL twice) count once: keep the first.
    if (!game || seen.has(game.gameKey)) return;
    seen.add(game.gameKey);
    games.push(game);
  });

  return {
    day,
    firstThisWeek,
    firstThisMonth,
    library,
    tracked,
    browser,
    version: body.version,
    games,
  };
}

const b = (value: boolean) => (value ? 1 : 0);

/**
 * Adds one report to the daily counters in a single `db.batch`, so it lands
 * atomically. Game rows go in multi-row upserts to stay under D1's 100 bound
 * parameters per statement (100 games = 20 statements).
 */
export async function applyUsageReport(db: D1Database, report: UsageReportInput): Promise<void> {
  const statements: D1PreparedStatement[] = [
    db
      .prepare(
        `INSERT INTO usage_install_daily (day, installs, weekly_installs, monthly_installs, playing_installs)
        VALUES (?, 1, ?, ?, ?)
        ON CONFLICT (day) DO UPDATE SET
          installs = installs + excluded.installs,
          weekly_installs = weekly_installs + excluded.weekly_installs,
          monthly_installs = monthly_installs + excluded.monthly_installs,
          playing_installs = playing_installs + excluded.playing_installs`,
      )
      .bind(
        report.day,
        b(report.firstThisWeek),
        b(report.firstThisMonth),
        b(report.games.some((game) => game.counters.players > 0)),
      ),
    db
      .prepare(
        `INSERT INTO usage_dim_daily (day, dim, value, count)
        VALUES (?, 'library', ?, 1), (?, 'tracked', ?, 1), (?, 'browser', ?, 1), (?, 'version', ?, 1)
        ON CONFLICT (day, dim, value) DO UPDATE SET count = count + excluded.count`,
      )
      .bind(
        report.day,
        report.library,
        report.day,
        report.tracked,
        report.day,
        report.browser,
        report.day,
        report.version,
      ),
  ];

  const rowPlaceholder = `(${GAME_COLUMNS.map(() => "?").join(", ")})`;
  const updates = GAME_COUNTERS.map((column) => `${column} = ${column} + excluded.${column}`).join(", ");
  for (let i = 0; i < report.games.length; i += GAME_ROWS_PER_STATEMENT) {
    const chunk = report.games.slice(i, i + GAME_ROWS_PER_STATEMENT);
    const values = chunk.flatMap((game) => [
      report.day,
      game.gameKey,
      game.registryGameId,
      ...GAME_COUNTERS.map((column) => game.counters[column]),
    ]);
    statements.push(
      db
        .prepare(
          `INSERT INTO usage_game_daily (${GAME_COLUMNS.join(", ")})
          VALUES ${chunk.map(() => rowPlaceholder).join(", ")}
          ON CONFLICT (day, game_key) DO UPDATE SET ${updates}`,
        )
        .bind(...values),
    );
  }

  await db.batch(statements);
}

/**
 * Deletes non-registry game rows older than 45 days unless that URL has ever
 * had a calendar month with at least 5 monthly players. Someone can like a
 * private page; its URL should not stay in the stats.
 */
export async function pruneUsage(db: D1Database, now = Date.now()): Promise<void> {
  await db
    .prepare(
      `DELETE FROM usage_game_daily
      WHERE registry_game_id IS NULL
        AND day < ?
        AND game_key NOT IN (
          SELECT game_key FROM usage_game_daily
          WHERE registry_game_id IS NULL
          GROUP BY game_key, substr(day, 1, 7)
          HAVING SUM(monthly_players) >= ?
        )`,
    )
    .bind(utcDay(now - PRUNE_AFTER_DAYS * DAY_MS), PRUNE_KEEP_MONTHLY_PLAYERS)
    .run();
}
