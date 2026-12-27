/**
 * What the background does by the clock while signed in: keep the squad in
 * step, notice invites, and send what could not be sent before. Signed out
 * there is no alarm and nothing is sent.
 */
import { browser } from "wxt/browser";
import { hasUnsentAvatar, uploadAvatar } from "./avatar";
import { flushSaved, hasUnsentSaves } from "./saved";
import { hasFriends } from "./social";
import { syncSquadIfOlderThan } from "./squad";
import { getSquad, getToken } from "./storage";
import { isOnGame } from "./visit";

export const CHORES_ALARM = "jamful-chores";
const IN_SQUAD_MINUTES = 0.5;
const ON_GAME_MINUTES = 1;
const IDLE_MINUTES = 5;
/** The same work also hangs on the tick of a visit. That one gives way, so that the alarm keeps its pace. */
const JUST_SYNCED_MS = 25_000;
const ALARM_JUST_SYNCED_MS = 5_000;

export async function doChores(byAlarm = false): Promise<void> {
  if (!(await getToken())) return;
  void sendUnsent();
  if ((await getSquad()).squad || (await hasFriends())) {
    await syncSquadIfOlderThan(byAlarm ? ALARM_JUST_SYNCED_MS : JUST_SYNCED_MS).catch(() => undefined);
  }
}

export async function sendUnsent(): Promise<void> {
  await Promise.all([uploadAvatar().catch(() => undefined), flushSaved().catch(() => undefined)]);
}

/** How often there is something to do, in minutes, or null when there is nothing. */
async function period(): Promise<number | null> {
  if (!(await getToken())) return null;
  if ((await getSquad()).squad) return IN_SQUAD_MINUTES;
  if ((await hasUnsentSaves()) || (await hasUnsentAvatar())) return ON_GAME_MINUTES;
  if (!(await hasFriends())) return null;
  return (await isOnGame()) ? ON_GAME_MINUTES : IDLE_MINUTES;
}

/** Set the alarm to what is going on now. */
export async function planChores(): Promise<void> {
  const [minutes, alarm] = await Promise.all([period(), browser.alarms.get(CHORES_ALARM)]);
  if (minutes === (alarm?.periodInMinutes ?? null)) return;
  if (minutes == null) await browser.alarms.clear(CHORES_ALARM);
  else await browser.alarms.create(CHORES_ALARM, { delayInMinutes: minutes, periodInMinutes: minutes });
}
