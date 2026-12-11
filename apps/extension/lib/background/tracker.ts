/**
 * Play tracking and presence (background only).
 *
 * Without the `tabs` permission, `tab.url` is only visible for origins with a
 * granted host permission (or a fresh `activeTab` grant). We additionally only
 * match likes whose `trackingEnabled` is true, so detection only ever sees
 * liked, permission-granted games. Incognito tabs are ignored.
 */
import { browser } from "wxt/browser";
import {
  HEARTBEAT_INTERVAL_MS,
  isPresenceEligible,
  matchTrackedLike,
  presenceUrl,
  transitionPlay,
  type LikeRecord,
} from "@jamful/extension-core";
import { hasDataConsent } from "../permissions";
import { STORAGE_KEYS } from "../storage-keys";
import { coercePlayState, inactiveSelfPresence, type PlayState } from "../state";
import { apiClient, apiClientWithToken } from "./api";
import { refreshToolbar } from "./feed";
import { applyPlayCredits, readLikes } from "./likes";
import { createQueue, getSelfPresence, getStored, getToken, isInvisible, setSelfPresence, setStored } from "./storage";
import { recordUsageEvaluate } from "./usage";

export const PLAY_TICK_ALARM = "jamful-play-tick";
/** Heartbeats are sent when at least this long has passed since the last one. */
const HEARTBEAT_MIN_GAP_MS = HEARTBEAT_INTERVAL_MS - 10_000;
const EVALUATE_DEBOUNCE_MS = 250;

const queue = createQueue();
let debounceTimer: ReturnType<typeof setTimeout> | null = null;

async function readPlayState(): Promise<PlayState> {
  return coercePlayState(await getStored(STORAGE_KEYS.playState));
}

/** URL of the focused window's active tab, when Jamful is allowed to see it. */
async function focusedTabUrl(): Promise<string | null> {
  try {
    const [tab] = await browser.tabs.query({ active: true, lastFocusedWindow: true });
    if (!tab || tab.incognito) return null;
    return tab.url ?? null;
  } catch {
    return null;
  }
}

/** Debounced evaluation for noisy tab/window events. */
export function scheduleEvaluate(): void {
  if (debounceTimer != null) clearTimeout(debounceTimer);
  debounceTimer = setTimeout(() => {
    debounceTimer = null;
    void evaluate();
  }, EVALUATE_DEBOUNCE_MS);
}

/**
 * Re-check the focused tab: update local play stats, then start, continue or
 * stop presence. Serialized; safe to call from any event.
 */
export function evaluate(opts: { forceHeartbeat?: boolean } = {}): Promise<void> {
  return queue(async () => {
    const now = Date.now();
    const likes = await readLikes();
    const url = await focusedTabUrl();
    const matched = url ? matchTrackedLike(url, likes) : null;

    const prev = await readPlayState();
    const { state, credits } = transitionPlay(prev, matched?.id ?? null, now);
    await applyPlayCredits(credits);
    // `likes` is still the pre-credit state, which the first-play flags need. Own queue; never throws.
    void recordUsageEvaluate(credits, likes, now);
    if (JSON.stringify(state) !== JSON.stringify(prev)) {
      await setStored({ [STORAGE_KEYS.playState]: state });
    }

    if (state.current) {
      if (!(await browser.alarms.get(PLAY_TICK_ALARM))) {
        await browser.alarms.create(PLAY_TICK_ALARM, { delayInMinutes: 1, periodInMinutes: 1 });
      }
    } else {
      await browser.alarms.clear(PLAY_TICK_ALARM).catch(() => undefined);
    }

    await syncPresence(matched, now, opts.forceHeartbeat === true);
    await refreshToolbar();
  });
}

async function syncPresence(like: LikeRecord | null, now: number, force: boolean): Promise<void> {
  const token = await getToken();
  const eligible =
    isPresenceEligible({
      hasAccount: !!token,
      invisible: await isInvisible(),
      like,
      consent: await hasDataConsent("browsingActivity"),
    }) && !!like && presenceUrl(like.url) != null;
  const current = await getSelfPresence();

  if (!eligible || !like || !token) {
    if (current.active) {
      await setSelfPresence(inactiveSelfPresence());
      if (token) await apiClient().stopPresence().catch(() => undefined);
    }
    return;
  }

  const sameGame = current.active && current.likeId === like.id;
  if (sameGame && !force && current.lastHeartbeatAt != null && now - current.lastHeartbeatAt < HEARTBEAT_MIN_GAP_MS) {
    return;
  }
  const client = apiClient();
  if (current.active && !sameGame) {
    await client.stopPresence().catch(() => undefined);
  }
  const url = presenceUrl(like.url)!;
  try {
    await client.heartbeat({ url, title: like.title });
    await setSelfPresence({ active: true, likeId: like.id, url, title: like.title, lastHeartbeatAt: now });
  } catch {
    // Retry on the next tick; do not claim to be sharing.
    if (current.active) await setSelfPresence(inactiveSelfPresence());
  }
}

/** Stop presence for a session that is being replaced or deleted (best effort). */
export async function stopPresenceForToken(token: string): Promise<void> {
  const current = await getSelfPresence();
  if (current.active) await setSelfPresence(inactiveSelfPresence());
  try {
    await apiClientWithToken(token).stopPresence();
  } catch {
    /* ignore */
  }
}
