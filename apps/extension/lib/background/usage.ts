/**
 * Anonymous daily usage reports (background only).
 *
 * Activity is recorded per UTC day into a local log, and each finished day is
 * sent once as a `UsageReportRequest` to `POST /v2/usage`: no Authorization
 * header, no install or account id, nothing finer than a day. Recording and
 * sending happen only while reporting is active (see `isUsageActive`).
 */
import { browser } from "wxt/browser";
import {
  buildUsageReport,
  coerceUsageLog,
  pendingUsageDays,
  pruneUsageLog,
  recordUsageLiked,
  recordUsagePlayCredits,
  recordUsageUnliked,
  removeUsageDay,
  touchUsageLog,
  type LikeRecord,
  type PlayCredit,
  type UsageLog,
} from "@jamful/extension-core";
import { isJamfulApiError } from "@jamful/extension-api";
import { USAGE_BROWSERS, usageCountBucket, type UsageBrowser } from "@jamful/shared";
import { IS_E2E_BUILD } from "../build-flags";
import { hasDataConsent } from "../permissions";
import { STORAGE_KEYS } from "../storage-keys";
import { coerceStoredLikes, likesList } from "../state";
import { apiClient } from "./api";
import { createQueue, getStored, setStored } from "./storage";

export const USAGE_ALARM = "jamful-usage";
const USAGE_ALARM_PERIOD_MINUTES = 360;
/**
 * After a failed send (offline, rate limited, server error) wait this long before
 * trying again. The background wakes about once a minute while a game is played,
 * and each wake would otherwise retry.
 */
const SEND_RETRY_DELAY_MS = 30 * 60_000;

/** Serializes every read-modify-write of the usage log. */
const logQueue = createQueue();
/** Serializes sends so two triggers cannot send the same day twice. */
const sendQueue = createQueue();

/**
 * Reports are active unless sharing is switched off in settings. On Firefox they
 * also need the "browsing activity" consent (always true on Chrome), and E2E
 * builds never report (tests run against a local worker and must not depend on
 * or produce reports).
 */
async function isUsageActive(): Promise<boolean> {
  if (IS_E2E_BUILD) return false;
  if ((await getStored(STORAGE_KEYS.usageSharing)) === false) return false;
  return hasDataConsent("browsingActivity");
}

async function readLog(): Promise<UsageLog> {
  return coerceUsageLog(await getStored(STORAGE_KEYS.usageLog));
}

/** Apply `fn` to the log if reporting is active; writes only when the log changed. Never throws. */
function updateLog(fn: (log: UsageLog) => UsageLog): Promise<void> {
  return logQueue(async () => {
    if (!(await isUsageActive())) return;
    const prev = await readLog();
    const next = fn(prev);
    if (JSON.stringify(next) !== JSON.stringify(prev)) await setStored({ [STORAGE_KEYS.usageLog]: next });
  }).catch(() => undefined);
}

/** From the tracker: today is an active day, plus any play credits (with the likes as they were before them). */
export function recordUsageEvaluate(credits: readonly PlayCredit[], likesBefore: readonly LikeRecord[], now: number): Promise<void> {
  return updateLog((log) => recordUsagePlayCredits(touchUsageLog(log, now), credits, likesBefore, now));
}

/** A like was created by the user (liking a page, or undoing an unlike). Imports do not count. */
export function recordUsageLike(url: string): Promise<void> {
  const now = Date.now();
  return updateLog((log) => recordUsageLiked(log, url, now));
}

/** A like was removed by the user. */
export function recordUsageUnlike(url: string): Promise<void> {
  const now = Date.now();
  return updateLog((log) => recordUsageUnliked(log, url, now));
}

/** Settings switch. Off deletes everything recorded so far. */
export async function setUsageSharing(enabled: boolean): Promise<void> {
  await logQueue(async () => {
    await setStored({ [STORAGE_KEYS.usageSharing]: enabled });
    if (!enabled) await browser.storage.local.remove(STORAGE_KEYS.usageLog);
  });
  if (enabled) void sendPendingUsage();
}

/** Create the periodic send alarm if it is missing. */
export async function ensureUsageAlarm(): Promise<void> {
  if (!(await browser.alarms.get(USAGE_ALARM))) {
    await browser.alarms.create(USAGE_ALARM, {
      delayInMinutes: USAGE_ALARM_PERIOD_MINUTES,
      periodInMinutes: USAGE_ALARM_PERIOD_MINUTES,
    });
  }
}

/** Browser family from the build target. A Chrome build installed in Edge or another Chromium browser reports `chrome`. */
function usageBrowser(): UsageBrowser {
  const target = String(import.meta.env.BROWSER ?? "").toLowerCase();
  return (USAGE_BROWSERS as readonly string[]).includes(target) ? (target as UsageBrowser) : "other";
}

/**
 * Send every finished day still in the log, oldest first. A day is removed
 * once the server accepted it or refused it for good (HTTP 400); any other
 * failure stops the run and leaves the rest for the next one. Never throws.
 */
export function sendPendingUsage(): Promise<void> {
  return sendQueue(async () => {
    const now = Date.now();
    const retryAfter = await getStored(STORAGE_KEYS.usageRetryAfter);
    // A value far in the future means the clock moved back: ignore it.
    if (typeof retryAfter === "number" && now < retryAfter && retryAfter - now <= SEND_RETRY_DELAY_MS) return;
    const log = await logQueue(async (): Promise<UsageLog | null> => {
      if (!(await isUsageActive())) return null;
      const prev = await readLog();
      const pruned = pruneUsageLog(prev, now);
      if (pruned !== prev) await setStored({ [STORAGE_KEYS.usageLog]: pruned });
      return pruned;
    });
    const days = log ? pendingUsageDays(log, now) : [];
    if (!log || days.length === 0) return;

    const likes = likesList(coerceStoredLikes(await getStored(STORAGE_KEYS.likes)));
    const ctx = {
      library: usageCountBucket(likes.length),
      tracked: usageCountBucket(likes.filter((l) => l.trackingEnabled).length),
      browser: usageBrowser(),
      version: browser.runtime.getManifest().version,
    };
    const client = apiClient(); // throws when the API base is not configured: nothing is sent

    for (const day of days) {
      // Sharing may have been switched off while a send was in flight.
      if (!(await isUsageActive())) return;
      const entry = log.days[day];
      if (!entry) continue;
      try {
        await client.sendUsageReport(buildUsageReport(day, entry, ctx));
      } catch (error) {
        if (!(isJamfulApiError(error) && error.status === 400)) {
          await setStored({ [STORAGE_KEYS.usageRetryAfter]: Date.now() + SEND_RETRY_DELAY_MS });
          return;
        }
      }
      await logQueue(async () => {
        const current = await readLog();
        const next = removeUsageDay(current, day);
        if (next !== current) await setStored({ [STORAGE_KEYS.usageLog]: next });
      });
    }
  }).catch(() => undefined);
}
