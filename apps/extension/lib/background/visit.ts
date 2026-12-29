/**
 * The visit: being on a game, with the popup open or not (background only).
 *
 * It is kept on this browser for everyone. On a game they curated, with an account and
 * not Hidden, the server hears about it too, so friends can see it: when it starts, when it ends, and
 * every `PRESENCE_RENEW_MS` in between. Nothing is sent for the first half
 * minute, so skipping through games costs nothing.
 *
 * An end the server did not get is kept and sent again, until it does or the visit's lease runs out.
 */
import { browser } from "wxt/browser";
import { PRESENCE_LEASE_MS, PRESENCE_RENEW_MS } from "@jamful/shared";
import { transitionPlay, type LikeRecord } from "@jamful/extension-core";
import { hasDataConsent } from "../permissions";
import { STORAGE_KEYS } from "../storage-keys";
import { coercePlayState, coerceUnsentEnds, coerceVisit, type UnsentEnd, type Visit } from "../state";
import { isSendable } from "../sendable";
import { apiClient } from "./api";
import { applyPlayCredits, readLikes } from "./likes";
import { createQueue, getStored, getToken, isHidden, setStored } from "./storage";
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

/** On a game right now, whether or not anyone is told. */
export async function isOnGame(): Promise<boolean> {
  return (await getVisit()) != null;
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

    await sendUnsentEnds(now);
    const before = await getVisit();
    const visit = await nextVisit(before, game, tab?.id ?? null, now, opts.resend === true);
    if (JSON.stringify(visit) !== JSON.stringify(before)) await setStored({ [STORAGE_KEYS.visit]: visit });

    if (play.current || (visit && (await getToken())) || (await getUnsentEnds()).length) {
      // Made anew for a new visit, so the first tick comes after half a minute.
      if (!before || before.sid !== visit?.sid || !(await browser.alarms.get(TICK_ALARM))) {
        await browser.alarms.create(TICK_ALARM, { delayInMinutes: 0.5, periodInMinutes: 1 });
      }
    } else {
      await browser.alarms.clear(TICK_ALARM);
    }
  });
}

async function nextVisit(
  visit: Visit | null,
  game: TabGame | null,
  tabId: number | null,
  now: number,
  resend: boolean,
): Promise<Visit | null> {
  // The browser was closed or asleep past the lease, so the server already ended this one.
  if (visit?.sentAt != null && now - visit.sentAt > PRESENCE_LEASE_MS) visit = null;

  if (!game || tabId == null) {
    if (!visit) return null;
    if (visit.sentAt == null || !(await stillOpen(visit))) return end(visit);
    const awaySince = visit.awaySince ?? now;
    return now - awaySince >= AWAY_MS ? end(visit) : tell({ ...visit, awaySince }, now, false);
  }

  if (visit && visit.url !== game.url) {
    await end(visit);
    visit = null;
  }
  visit ??= {
    url: game.url,
    title: game.title,
    sid: crypto.randomUUID(),
    tabId,
    startedAt: now,
    sentAt: null,
    awaySince: null,
  };
  return tell({ ...visit, title: game.title, tabId, awaySince: null }, now, resend);
}

/** Send what is due: the start, a renewal, or that it is over because friends may not see it any more. */
async function tell(visit: Visit, now: number, resend: boolean): Promise<Visit> {
  if (!(await mayTell(visit))) {
    await end(visit);
    return visit.sentAt == null ? visit : { ...visit, sentAt: null };
  }
  const due =
    visit.sentAt == null ? now - visit.startedAt >= START_AFTER_MS : resend || now - visit.sentAt >= RENEW_AFTER_MS;
  return due ? send(visit, now) : visit;
}

/** Signed up, not Hidden, and allowed to send. */
export async function friendsMaySee(): Promise<boolean> {
  return (await getToken()) != null && !(await isHidden()) && (await hasDataConsent("browsingActivity"));
}

/** A game friends see you play, when they may see you at all. */
export const isShown = (like: LikeRecord): boolean => like.curatedAt != null && isSendable(like.url);

async function mayTell(visit: Visit): Promise<boolean> {
  return (await friendsMaySee()) && (await readLikes()).some((like) => like.url === visit.url && isShown(like));
}

async function send(visit: Visit, now: number): Promise<Visit> {
  try {
    // An end of this same visit that is still waiting would undo this.
    await forgetEnd(visit.sid);
    await apiClient().arrive({ url: visit.url, sid: visit.sid, title: visit.title });
    return { ...visit, sentAt: now };
  } catch {
    return visit; // tried again on the next tick
  }
}

async function end(visit: Visit | null): Promise<null> {
  if (visit?.sentAt == null) return null;
  if (!(await delivered(visit.sid))) {
    await setUnsentEnds([...(await getUnsentEnds()), { sid: visit.sid, until: visit.sentAt + PRESENCE_LEASE_MS }]);
  }
  return null;
}

/** True when the server knows the visit is over. */
async function delivered(sid: string): Promise<boolean> {
  try {
    await apiClient().leave({ sid });
    return true;
  } catch {
    return false;
  }
}

async function getUnsentEnds(): Promise<UnsentEnd[]> {
  return coerceUnsentEnds(await getStored(STORAGE_KEYS.unsentEnds));
}

async function setUnsentEnds(ends: UnsentEnd[]): Promise<void> {
  await setStored({ [STORAGE_KEYS.unsentEnds]: ends });
}

async function forgetEnd(sid: string): Promise<void> {
  const ends = await getUnsentEnds();
  if (ends.some((end) => end.sid === sid)) await setUnsentEnds(ends.filter((end) => end.sid !== sid));
}

/** Past its lease the server has ended a visit itself. */
async function sendUnsentEnds(now: number): Promise<void> {
  for (const { sid, until } of await getUnsentEnds()) {
    if (until <= now || (await delivered(sid))) await forgetEnd(sid);
  }
}

/** Is the visit's tab still on its game, just not in front? */
async function stillOpen(visit: Visit): Promise<boolean> {
  const tab = await browser.tabs.get(visit.tabId).catch(() => undefined);
  return (await gameInTab(tab, await readLikes()))?.url === visit.url;
}

/** Tell the server the visit is over now, while the current account's token is still there to say so. */
export function endVisit(): Promise<void> {
  return queue(async () => {
    const visit = await getVisit();
    if (!visit) return;
    await end(visit);
    await setStored({ [STORAGE_KEYS.visit]: { ...visit, sentAt: null } });
    if ((await getUnsentEnds()).length) await browser.alarms.create(TICK_ALARM, { delayInMinutes: 0.5, periodInMinutes: 1 });
  });
}
