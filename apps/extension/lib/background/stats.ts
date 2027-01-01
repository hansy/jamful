/**
 * Usage stats (background only), for those who said yes on the welcome screen.
 *
 * Two things are sent, as they happen:
 * - to PostHog, what was done in Jamful, under a random id that is made here and
 *   linked to nothing. A game is named only when it is one that Jamful approved.
 * - to Jamful's server, that some game was played, saved or removed. It adds one to
 *   that game's count for the day, and is not told which browser it came from.
 *
 * Never sent: usernames, email addresses, anything typed, or other sites.
 * docs/API.md section 2 and the website's privacy page say the same, so change them together.
 */
import { browser } from "wxt/browser";
import { isJamfulApiError } from "@jamful/extension-api";
import { isReportableUrl, MAX_CHECKPOINT_GAP_MS } from "@jamful/extension-core";
import type { RandomGame, UsageEventRequest } from "@jamful/shared";
import type { PlaySource } from "../messages";
import { hasStatsConsent } from "../permissions";
import { STORAGE_KEYS } from "../storage-keys";
import { apiClient } from "./api";
import { createQueue, getAccount, getFriendsCache, getStored, getToken, setStored } from "./storage";
import type { TabGame } from "./tabs";

type Value = string | number | boolean;
type PostHogEvent = { event: string; uuid: string; timestamp: string; distinct_id: string; properties: Record<string, Value> };
type Unsent = { id: string; to: "posthog"; body: PostHogEvent } | { id: string; to: "jamful"; body: UsageEventRequest };

type Stats = {
  /** Made here at random, and made anew when stats are turned off and on. */
  id: string;
  /** Game address to the last week it was counted as played. Only this week and the last. */
  weeks: Record<string, number>;
  outbox: Unsent[];
};

type StatsPlay = {
  url: string;
  source: PlaySource;
  saved: boolean;
  playedMs: number;
  /** When it was last in front. */
  at: number;
  /** It is in front now, as far as is known. */
  on: boolean;
  /** It was counted as played, which happens once. */
  counted: boolean;
};

/** A game counts as played after this long. */
const PLAYED_AFTER_MS = 2 * 60_000;
/** Coming back to a game after longer than this is playing it again. */
const SAME_PLAY_MS = 30 * 60_000;
const DAY_MS = 86_400_000;
/** What can wait to be sent. Without a connection for long, the oldest goes. */
const OUTBOX_MAX = 200;
const BATCH = 50;

/** Without a key, as in development, nothing is kept for PostHog. */
const POSTHOG_KEY = import.meta.env.WXT_POSTHOG_KEY;
const POSTHOG_HOST = (import.meta.env.WXT_POSTHOG_HOST || "https://eu.i.posthog.com").replace(/\/+$/, "");

/** One change to what is stored at a time, in the order things happened. */
const queue = createQueue();
const sendQueue = createQueue();

export async function isSharingStats(): Promise<boolean> {
  return (await getStored(STORAGE_KEYS.usageSharing)) === true && (await hasStatsConsent());
}

const readStats = async () => (await getStored(STORAGE_KEYS.stats)) as Stats | undefined;

/** The week of a time, Monday to Sunday in UTC, as a number. The first day there was, was a Thursday. */
const weekOf = (at: number) => Math.floor((Math.floor(at / DAY_MS) + 3) / 7);

/** Change what is stored while sharing. Never throws. */
function change(fn: (stats: Stats) => Stats | Promise<Stats>): void {
  void queue(async () => {
    if (!(await isSharingStats())) return;
    const next = await fn((await readStats()) ?? (await newStats()));
    await setStored({ [STORAGE_KEYS.stats]: { ...next, outbox: next.outbox.slice(-OUTBOX_MAX) } });
  })
    .then(sendStats)
    .catch(() => undefined);
}

async function newStats(): Promise<Stats> {
  const stats: Stats = { id: crypto.randomUUID(), weeks: {}, outbox: [] };
  return POSTHOG_KEY ? add(stats, await posthogEvent(stats.id, new Date().toISOString(), "started")) : stats;
}

/** Something they did. `game` is its address. */
export function record(event: string, properties: Record<string, Value> = {}, game?: string): void {
  if (!POSTHOG_KEY) return;
  const at = new Date().toISOString();
  change(async (stats) => add(stats, await posthogEvent(stats.id, at, event, properties, game)));
}

/** A game was saved or removed. Undoing either does the other, and is not counted as meant that way. */
export function recordSaved(saved: boolean, game: string, { undo, source }: { undo: boolean; source?: PlaySource }): void {
  change((stats) => add(stats, ...gameCount({ url: game, event: saved ? "save" : "remove" })));
  if (undo) record("undone", { what: saved ? "remove" : "save" }, game);
  else record(saved ? "game_saved" : "game_removed", source ? { source } : {}, game);
}

/** Empty for an address that stays in the browser: a local or private one. */
function gameCount(body: UsageEventRequest): Unsent[] {
  return isReportableUrl(body.url) ? [{ id: crypto.randomUUID(), to: "jamful", body }] : [];
}

const add = (stats: Stats, ...unsent: Unsent[]): Stats => ({ ...stats, outbox: [...stats.outbox, ...unsent] });

async function posthogEvent(
  id: string,
  timestamp: string,
  event: string,
  properties: Record<string, Value> = {},
  game?: string,
): Promise<Unsent> {
  const uuid = crypto.randomUUID();
  return {
    id: uuid,
    to: "posthog",
    body: {
      event,
      uuid,
      timestamp,
      distinct_id: id,
      properties: {
        ...properties,
        ...(game && (await isApproved(game)) ? { game } : {}),
        ...(await about()),
        // No profile of a person, and no place worked out from the IP address.
        $process_person_profile: false,
        $geoip_disable: true,
      },
    },
  };
}

/** What goes with everything. */
async function about(): Promise<Record<string, Value>> {
  const [token, account, { data }] = await Promise.all([getToken(), getAccount(), getFriendsCache()]);
  const friends = token ? (data?.friends.length ?? 0) : 0;
  return {
    browser: import.meta.env.BROWSER,
    version: browser.runtime.getManifest().version,
    account: !token ? "none" : account.me?.anonymous ? "anonymous" : "jamful",
    friends: friends === 0 ? "0" : friends < 3 ? "1-2" : friends < 10 ? "3-9" : "10+",
  };
}

/** As far as this browser knows: Random game had it, or has it to show. */
async function isApproved(url: string): Promise<boolean> {
  const [batch, seen] = await Promise.all([getStored(STORAGE_KEYS.randomGames), getStored(STORAGE_KEYS.seenGames)]);
  const games = (batch as { games?: RandomGame[] } | undefined)?.games ?? [];
  return games.some((game) => game.url === url) || (Array.isArray(seen) && seen.includes(url));
}

// ---- Playing ---------------------------------------------------------------

/**
 * The game in front now, or null. Counts a game as played once it has been in front for two minutes.
 * Returns whether one is in front, and so whether to call this again within a minute or so.
 */
export async function notePlaying(game: TabGame | null, now: number): Promise<boolean> {
  return queue(async () => {
    if (!(await isSharingStats())) return false;
    const was = (await getStored(STORAGE_KEYS.statsPlay)) as StatsPlay | undefined;
    const gap = was ? now - was.at : 0;
    // A longer gap is a computer that slept, and a negative one a clock that was put back.
    const playedMs = (was?.playedMs ?? 0) + (was?.on && gap > 0 && gap <= MAX_CHECKPOINT_GAP_MS ? gap : 0);
    const before = was && { ...was, playedMs, at: was.on ? now : was.at };
    if (before && !before.counted && playedMs >= PLAYED_AFTER_MS) {
      before.counted = true;
      recordPlayed(before, now);
    }
    const same = before && before.url === game?.url && gap <= SAME_PLAY_MS ? before : null;
    const next: StatsPlay | undefined = game
      ? {
          playedMs: 0,
          counted: false,
          ...same,
          url: game.url,
          source: game.source,
          saved: game.like != null,
          at: now,
          on: true,
        }
      : before && { ...before, on: false };
    if (next && JSON.stringify(next) !== JSON.stringify(was)) await setStored({ [STORAGE_KEYS.statsPlay]: next });
    return game != null;
  }).catch(() => false);
}

function recordPlayed({ url, source, saved }: StatsPlay, now: number): void {
  const week = weekOf(now);
  change(async (stats) => {
    const first = stats.weeks[url] !== week;
    const returning = stats.weeks[url] === week - 1;
    const recent = Object.entries(stats.weeks).filter(([, at]) => at >= week - 1);
    const properties = { source, saved, first_this_week: first };
    return add(
      { ...stats, weeks: { ...Object.fromEntries(recent), [url]: week } },
      ...(first ? gameCount({ url, event: "play", returning }) : []),
      ...(POSTHOG_KEY ? [await posthogEvent(stats.id, new Date(now).toISOString(), "game_played", properties, url)] : []),
    );
  });
}

// ---- Sending ---------------------------------------------------------------

/** Send what is waiting. What can't be sent now stays for the next time something happens. Never throws. */
export function sendStats(): Promise<void> {
  return sendQueue(async () => {
    await Promise.all([sendTo("posthog", BATCH, toPostHog), sendTo("jamful", 1, toJamful)]);
  }).catch(() => undefined);
}

/** `deliver` says whether it is done with them: taken, or refused for good. */
async function sendTo(to: Unsent["to"], atOnce: number, deliver: (items: Unsent[]) => Promise<boolean>): Promise<void> {
  // Asked again each time, since it can be switched off meanwhile.
  while (await isSharingStats()) {
    const items = ((await readStats())?.outbox ?? []).filter((item) => item.to === to).slice(0, atOnce);
    if (items.length === 0 || !(await deliver(items))) return;
    const sent = new Set(items.map((item) => item.id));
    await queue(async () => {
      const stats = await readStats();
      if (!stats) return;
      await setStored({ [STORAGE_KEYS.stats]: { ...stats, outbox: stats.outbox.filter((item) => !sent.has(item.id)) } });
    });
  }
}

async function toPostHog(items: Unsent[]): Promise<boolean> {
  try {
    const { ok, status } = await fetch(`${POSTHOG_HOST}/batch/`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ api_key: POSTHOG_KEY, batch: items.map((item) => item.body) }),
      credentials: "omit",
      referrerPolicy: "no-referrer",
    });
    return ok || (status >= 400 && status < 500 && status !== 408 && status !== 429);
  } catch {
    return false;
  }
}

async function toJamful([item]: Unsent[]): Promise<boolean> {
  try {
    await apiClient().countUsage(item!.body as UsageEventRequest);
    return true;
  } catch (error) {
    return isJamfulApiError(error, "invalid_request");
  }
}

// ---- Their choice ----------------------------------------------------------

/** Off deletes the id, and what was not sent yet. */
export function setUsageSharing(enabled: boolean): Promise<void> {
  return queue(async () => {
    await setStored({ [STORAGE_KEYS.usageSharing]: enabled });
    if (!enabled) await browser.storage.local.remove([STORAGE_KEYS.stats, STORAGE_KEYS.statsPlay]);
  });
}
