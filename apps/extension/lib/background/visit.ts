/**
 * The visit: being on a game, with or without any Jamful UI open (background only).
 *
 * The server hears when a visit starts, when it ends, and every
 * `PRESENCE_RENEW_MS` in between. Nothing is sent for the first half minute,
 * so skipping through games costs nothing. An open popup or side panel joins
 * the same visit straight away over its own connection (lib/room.ts).
 */
import { browser } from "wxt/browser";
import { PRESENCE_LEASE_MS, PRESENCE_RENEW_MS } from "@jamful/shared";
import { transitionPlay } from "@jamful/extension-core";
import { hasDataConsent } from "../permissions";
import { STORAGE_KEYS } from "../storage-keys";
import { coercePlayState, coerceVisit, type Visit } from "../state";
import { showLive } from "../toolbar-icon";
import { apiClient } from "./api";
import { applyPlayCredits, readLikes } from "./likes";
import { createQueue, getStored, getToken, isInvisible, setStored } from "./storage";
import { focusedTab, gameInTab, type TabGame } from "./tabs";
import { recordUsageEvaluate } from "./usage";

export const TICK_ALARM = "jamful-tick";
/** Half a minute, the shortest alarm browsers allow; a little less here so it never just misses. */
const START_AFTER_MS = 25_000;
/** Looking at another tab for up to a minute does not end a visit. */
const AWAY_MS = 55_000;
const RENEW_AFTER_MS = PRESENCE_RENEW_MS - 30_000;
const EVALUATE_DEBOUNCE_MS = 250;

const queue = createQueue();
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

export async function getVisit(): Promise<Visit | null> {
  return coerceVisit(await getStored(STORAGE_KEYS.visit));
}

/** Debounced evaluation for noisy tab and window events. */
export function scheduleEvaluate(): void {
  if (debounceTimer != null) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void evaluate();
  }, EVALUATE_DEBOUNCE_MS);
}

/** Re-check the focused tab, then update play time and the visit. Serialized; safe from any event. */
export function evaluate(opts: { resend?: boolean } = {}): Promise<void> {
  return queue(async () => {
    const now = Date.now();
    const likes = await readLikes();
    const tab = await focusedTab();
    const game = await gameInTab(tab, likes);

    const prevPlay = coercePlayState(await getStored(STORAGE_KEYS.playState));
    const { state: play, credits } = transitionPlay(prevPlay, game?.like?.id ?? null, now);
    await applyPlayCredits(credits);
    // `likes` is still the pre-credit state, which the first-play flags need. Own queue; never throws.
    void recordUsageEvaluate(credits, likes, now);
    if (JSON.stringify(play) !== JSON.stringify(prevPlay)) await setStored({ [STORAGE_KEYS.playState]: play });

    const before = await getVisit();
    const visit = await nextVisit(before, game, tab?.id ?? null, now, opts.resend === true);
    if (JSON.stringify(visit) !== JSON.stringify(before)) await setStored({ [STORAGE_KEYS.visit]: visit });

    if (play.current || visit) {
      // Re-created when it is missing, so the first tick comes after half a minute.
      if (!before || before.sid !== visit?.sid || !(await browser.alarms.get(TICK_ALARM))) {
        await browser.alarms.create(TICK_ALARM, { delayInMinutes: 0.5, periodInMinutes: 1 });
      }
    } else {
      await browser.alarms.clear(TICK_ALARM);
    }
    await showLive(visit?.sentAt != null ? visit.title : null);
  });
}

async function nextVisit(
  visit: Visit | null,
  game: TabGame | null,
  tabId: number | null,
  now: number,
  resend: boolean,
): Promise<Visit | null> {
  const allowed = !(await isInvisible()) && (await hasDataConsent("browsingActivity"));
  if (!allowed) return end(visit);

  // The browser was closed or asleep past the lease, so the server already ended this one.
  if (visit?.sentAt != null && now - visit.sentAt > PRESENCE_LEASE_MS) visit = null;

  if (!game || tabId == null) {
    if (!visit) return null;
    if (visit.sentAt == null || !(await stillOpen(visit))) return end(visit);
    if (visit.awaySince == null) return { ...visit, awaySince: now };
    return now - visit.awaySince >= AWAY_MS ? end(visit) : renew(visit, now, false);
  }

  if (visit && visit.url !== game.url) {
    await end(visit);
    visit = null;
  }
  const share = game.like?.sharePresence === true;
  if (!visit) {
    return {
      url: game.url,
      title: game.title,
      sid: crypto.randomUUID(),
      tabId,
      share,
      startedAt: now,
      sentAt: null,
      awaySince: null,
    };
  }
  const changed = visit.share !== share;
  const current: Visit = { ...visit, title: game.title, tabId, share, awaySince: null };
  if (current.sentAt == null) return now - current.startedAt >= START_AFTER_MS ? send(current, now) : current;
  return renew(current, now, resend || changed);
}

function renew(visit: Visit, now: number, force: boolean): Promise<Visit> | Visit {
  return force || now - visit.sentAt! >= RENEW_AFTER_MS ? send(visit, now) : visit;
}

async function send(visit: Visit, now: number): Promise<Visit> {
  try {
    const share = visit.share && (await getToken()) != null;
    await apiClient().arrive({ url: visit.url, sid: visit.sid, title: visit.title, share });
    return { ...visit, sentAt: now };
  } catch {
    return visit; // tried again on the next tick
  }
}

async function end(visit: Visit | null): Promise<null> {
  if (visit?.sentAt != null) await apiClient().leave({ url: visit.url, sid: visit.sid }).catch(() => undefined);
  return null;
}

/** Is the visit's tab still on its game, just not in front? */
async function stillOpen(visit: Visit): Promise<boolean> {
  const tab = await browser.tabs.get(visit.tabId).catch(() => undefined);
  return (await gameInTab(tab, await readLikes()))?.url === visit.url;
}

/** End the visit now, while the current account's token is still there to say so. */
export function endVisit(): Promise<void> {
  return queue(async () => {
    const visit = await getVisit();
    if (!visit) return;
    await end(visit);
    await setStored({ [STORAGE_KEYS.visit]: null });
    await showLive(null);
  });
}
