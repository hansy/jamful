/**
 * Anonymous daily usage reports (`POST /v2/usage`, contract in shared/social.ts).
 *
 * The background keeps a small local log of what happened per UTC day and, once
 * a day has finished, turns it into one report. Unique counts work without any
 * identifier: the log knows whether this is the browser's (or a game's) first
 * day in an ISO week or month and the report carries that as a flag.
 * All functions are pure; `now` is always passed in.
 */
import {
  USAGE_MAX_DAY_AGE_DAYS,
  USAGE_MAX_GAMES,
  USAGE_MAX_SESSIONS,
  usagePlayTimeBucket,
  type UsageBrowser,
  type UsageCountBucket,
  type UsageReportGame,
  type UsageReportRequest,
} from "@jamful/shared";
import type { LikeRecord } from "./likes";
import type { PlayCredit } from "./play";
import { MAX_GAME_URL_LENGTH, normalizeGameUrl } from "./url";

export type UsageDayGame = {
  played: boolean;
  playMs: number;
  sessions: number;
  /** Flags below are computed once, when the game is first marked played that day. */
  firstEver: boolean;
  firstThisWeek: boolean;
  firstThisMonth: boolean;
  playedLastWeek: boolean;
  /** Net effect of likes and unlikes within the day: at most one of these is true. */
  liked: boolean;
  unliked: boolean;
};

export type UsageDay = {
  firstThisWeek: boolean;
  firstThisMonth: boolean;
  /** Keyed by `like.url`. */
  games: Record<string, UsageDayGame>;
};

export type UsageLog = {
  version: 1;
  /** Latest UTC day with recorded activity; the first-of-week/month flags are computed against it. */
  lastDay: string | null;
  /** Keyed by UTC day, `YYYY-MM-DD`. */
  days: Record<string, UsageDay>;
};

const DAY_MS = 86_400_000;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function emptyUsageLog(): UsageLog {
  return { version: 1, lastDay: null, days: {} };
}

/** UTC day of a timestamp, `YYYY-MM-DD`. */
export function utcDay(ts: number): string {
  return new Date(ts).toISOString().slice(0, 10);
}

function dayStart(day: string): number {
  return Date.parse(`${day}T00:00:00Z`);
}

function isValidDay(day: string): boolean {
  return DAY_PATTERN.test(day) && Number.isFinite(dayStart(day)) && utcDay(dayStart(day)) === day;
}

/** ISO week (Monday-based, UTC) of a day, e.g. `2026-W50`. */
export function isoWeekKey(day: string): string {
  const d = new Date(dayStart(day));
  const weekday = d.getUTCDay() || 7; // Monday 1 .. Sunday 7
  // The Thursday of this week decides the ISO year.
  d.setUTCDate(d.getUTCDate() + 4 - weekday);
  const year = d.getUTCFullYear();
  const week = Math.ceil(((d.getTime() - Date.UTC(year, 0, 1)) / DAY_MS + 1) / 7);
  return `${year}-W${String(week).padStart(2, "0")}`;
}

/** Calendar month of a day, e.g. `2026-12`. */
export function monthKey(day: string): string {
  return day.slice(0, 7);
}

function previousIsoWeekKey(day: string): string {
  return isoWeekKey(utcDay(dayStart(day) - 7 * DAY_MS));
}

function emptyDayGame(): UsageDayGame {
  return {
    played: false,
    playMs: 0,
    sessions: 0,
    firstEver: false,
    firstThisWeek: false,
    firstThisMonth: false,
    playedLastWeek: false,
    liked: false,
    unliked: false,
  };
}

/** Validate an unknown stored value into a UsageLog (bad entries are dropped). */
export function coerceUsageLog(raw: unknown): UsageLog {
  if (!raw || typeof raw !== "object") return emptyUsageLog();
  const v = raw as Record<string, unknown>;
  if (v.version !== 1) return emptyUsageLog();
  const lastDay = typeof v.lastDay === "string" && isValidDay(v.lastDay) ? v.lastDay : null;
  const days: Record<string, UsageDay> = {};
  const rawDays = v.days && typeof v.days === "object" ? (v.days as Record<string, unknown>) : {};
  const bool = (x: unknown) => x === true;
  const count = (x: unknown) => (typeof x === "number" && Number.isFinite(x) && x > 0 ? x : 0);
  for (const [day, d] of Object.entries(rawDays)) {
    if (!isValidDay(day) || !d || typeof d !== "object") continue;
    const dv = d as Record<string, unknown>;
    const games: Record<string, UsageDayGame> = {};
    const rawGames = dv.games && typeof dv.games === "object" ? (dv.games as Record<string, unknown>) : {};
    for (const [url, g] of Object.entries(rawGames)) {
      if (!g || typeof g !== "object") continue;
      const gv = g as Record<string, unknown>;
      games[url] = {
        played: bool(gv.played),
        playMs: count(gv.playMs),
        sessions: Math.floor(count(gv.sessions)),
        firstEver: bool(gv.firstEver),
        firstThisWeek: bool(gv.firstThisWeek),
        firstThisMonth: bool(gv.firstThisMonth),
        playedLastWeek: bool(gv.playedLastWeek),
        liked: bool(gv.liked),
        unliked: bool(gv.unliked),
      };
    }
    days[day] = { firstThisWeek: bool(dv.firstThisWeek), firstThisMonth: bool(dv.firstThisMonth), games };
  }
  return { version: 1, lastDay, days };
}

/**
 * Make sure `day` has an entry, computing its first-of-week/month flags from
 * `lastDay` when it is created. `lastDay` only moves forward, so a clock that
 * jumps back does not make a later day look like the first of its week again.
 */
function ensureDay(log: UsageLog, day: string): UsageLog {
  if (log.days[day]) return log;
  const last = log.lastDay;
  const entry: UsageDay = {
    firstThisWeek: last == null || isoWeekKey(last) !== isoWeekKey(day),
    firstThisMonth: last == null || monthKey(last) !== monthKey(day),
    games: {},
  };
  return {
    ...log,
    lastDay: last == null || day > last ? day : last,
    days: { ...log.days, [day]: entry },
  };
}

/** Mark today as an active day (creates its entry once). Returns the same object when nothing changed. */
export function touchUsageLog(log: UsageLog, now: number): UsageLog {
  return ensureDay(log, utcDay(now));
}

function updateGame(log: UsageLog, day: string, url: string, fn: (g: UsageDayGame) => UsageDayGame): UsageLog {
  const withDay = ensureDay(log, day);
  const d = withDay.days[day]!;
  const game = fn(d.games[url] ?? emptyDayGame());
  return { ...withDay, days: { ...withDay.days, [day]: { ...d, games: { ...d.games, [url]: game } } } };
}

/**
 * Record play credits from the tracker. `likesBefore` are the like records as
 * they were before the credits were applied: the first-play flags describe the
 * game's history up to this play. Each credit counts on the UTC day of `credit.at`.
 */
export function recordUsagePlayCredits(
  log: UsageLog,
  credits: readonly PlayCredit[],
  likesBefore: readonly Pick<LikeRecord, "id" | "url" | "playCount" | "lastPlayedAt">[],
  _now: number,
): UsageLog {
  let next = log;
  for (const credit of credits) {
    const like = likesBefore.find((l) => l.id === credit.likeId);
    if (!like) continue;
    const day = utcDay(credit.at);
    next = updateGame(next, day, like.url, (g) => {
      const out = {
        ...g,
        playMs: g.playMs + Math.max(0, credit.creditMs),
        sessions: g.sessions + (credit.newSession ? 1 : 0),
        played: true,
      };
      if (!g.played) {
        const prev = like.lastPlayedAt == null ? null : utcDay(like.lastPlayedAt);
        out.firstEver = like.playCount === 0 && like.lastPlayedAt == null;
        out.firstThisWeek = prev == null || isoWeekKey(prev) !== isoWeekKey(day);
        out.firstThisMonth = prev == null || monthKey(prev) !== monthKey(day);
        out.playedLastWeek = prev != null && isoWeekKey(prev) === previousIsoWeekKey(day);
      }
      return out;
    });
  }
  return next;
}

/** A like was added today. Undoes an unlike from the same day instead of counting twice. */
export function recordUsageLiked(log: UsageLog, url: string, now: number): UsageLog {
  return updateGame(log, utcDay(now), url, (g) =>
    g.unliked ? { ...g, unliked: false } : { ...g, liked: true },
  );
}

/** A like was removed today. Undoes a like from the same day instead of counting twice. */
export function recordUsageUnliked(log: UsageLog, url: string, now: number): UsageLog {
  return updateGame(log, utcDay(now), url, (g) =>
    g.liked ? { ...g, liked: false } : { ...g, unliked: true },
  );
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
 * True when a game URL may appear in a report: https, at most 512 characters,
 * on a public internet name. Local and private addresses never leave the browser.
 */
export function isReportableUrl(url: string): boolean {
  const n = normalizeGameUrl(url);
  if (!n || n.protocol !== "https:" || n.url.length > MAX_GAME_URL_LENGTH) return false;
  const host = n.hostname.replace(/\.$/, "");
  if (!host || host === "localhost") return false;
  // IPv6 literals keep their brackets in `hostname`; the URL parser turns every numeric IPv4 form into dotted decimal.
  if (host.startsWith("[") || host.includes(":")) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false;
  if (!host.includes(".")) return false;
  const dotted = `.${host}`;
  return !PRIVATE_SUFFIXES.some((s) => dotted.endsWith(s));
}

function dayAgeDays(day: string, now: number): number {
  return Math.round((dayStart(utcDay(now)) - dayStart(day)) / DAY_MS);
}

/** Finished days (before today, UTC) still young enough to be accepted, oldest first. */
export function pendingUsageDays(log: UsageLog, now: number): string[] {
  return Object.keys(log.days)
    .filter((day) => {
      const age = dayAgeDays(day, now);
      return age >= 1 && age <= USAGE_MAX_DAY_AGE_DAYS;
    })
    .sort();
}

/** Drop days too old to be accepted. Returns the same object when nothing changed. */
export function pruneUsageLog(log: UsageLog, now: number): UsageLog {
  const stale = Object.keys(log.days).filter((day) => dayAgeDays(day, now) > USAGE_MAX_DAY_AGE_DAYS);
  if (stale.length === 0) return log;
  const days = { ...log.days };
  for (const day of stale) delete days[day];
  return { ...log, days };
}

/** Remove one day (after it was sent, or refused for good). */
export function removeUsageDay(log: UsageLog, day: string): UsageLog {
  if (!log.days[day]) return log;
  const days = { ...log.days };
  delete days[day];
  return { ...log, days };
}

export type UsageReportContext = {
  library: UsageCountBucket;
  tracked: UsageCountBucket;
  browser: UsageBrowser;
  version: string;
};

/**
 * Build the report for one finished day. Only reportable URLs; a game is
 * included when it was played, or liked or unliked after the same-day net-out.
 * Over the limit, played games with the most play time are kept first.
 */
export function buildUsageReport(day: string, entry: UsageDay, ctx: UsageReportContext): UsageReportRequest {
  const rows = Object.entries(entry.games)
    .filter(([url, g]) => (g.played || g.liked || g.unliked) && isReportableUrl(url))
    .sort(([, a], [, b]) => Number(b.played) - Number(a.played) || b.playMs - a.playMs)
    .slice(0, USAGE_MAX_GAMES);
  const games: UsageReportGame[] = rows.map(([url, g]) => {
    const out: UsageReportGame = { url: normalizeGameUrl(url)!.url };
    if (g.played) {
      out.play = {
        time: usagePlayTimeBucket(g.playMs),
        sessions: Math.min(Math.max(0, Math.floor(g.sessions)), USAGE_MAX_SESSIONS),
        first_ever: g.firstEver,
        first_this_week: g.firstThisWeek,
        first_this_month: g.firstThisMonth,
        played_last_week: g.playedLastWeek,
      };
    }
    if (g.liked) out.liked = true;
    if (g.unliked) out.unliked = true;
    return out;
  });
  return {
    day,
    first_this_week: entry.firstThisWeek,
    first_this_month: entry.firstThisMonth,
    library: ctx.library,
    tracked: ctx.tracked,
    browser: ctx.browser,
    version: ctx.version,
    games,
  };
}
