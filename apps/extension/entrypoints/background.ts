import { browser } from "wxt/browser";
import { refreshMeIfStale } from "../lib/background/account";
import { ensureAvatar } from "../lib/background/avatar";
import { CHORES_ALARM, doChores, planChores, sendUnsent } from "../lib/background/chores";
import { onExternalMessage } from "../lib/background/external";
import { noteTabLoading, paintTabs } from "../lib/background/playing";
import { onInternalMessage } from "../lib/background/router";
import { getSquad } from "../lib/background/storage";
import { forgetOpenedTab, noteTabUpdate } from "../lib/background/tabs";
import { ensureUsageAlarm, sendPendingUsage, USAGE_ALARM } from "../lib/background/usage";
import { evaluate, scheduleEvaluate, TICK_ALARM } from "../lib/background/visit";
import { SESSION_KEYS, STORAGE_KEYS } from "../lib/storage-keys";
import { showBadge } from "../lib/toolbar-icon";

/** What decides whether friends can see you on a tab, besides the tab itself. */
const PLAYING_DEPENDS_ON = [STORAGE_KEYS.accessToken, STORAGE_KEYS.account, STORAGE_KEYS.likes, STORAGE_KEYS.visit];

/** What decides how often chores are due (lib/background/chores.ts). */
const CHORES_DEPEND_ON = [
  STORAGE_KEYS.accessToken,
  STORAGE_KEYS.squad,
  STORAGE_KEYS.friendsCache,
  STORAGE_KEYS.visit,
  STORAGE_KEYS.savedSync,
  STORAGE_KEYS.avatar,
];

/**
 * Background: the single writer of extension storage. In lib/background/:
 * - tabs.ts: which game a tab is on; visit.ts: being on it (play time, telling friends)
 * - playing.ts: the amber toolbar button on tabs where friends can see you
 * - go.ts: Random game, and opening games
 * - likes.ts: saved games on this browser; saved.ts: the account's copy of them
 * - account.ts, oauth.ts: signing in; avatar.ts: your avatar
 * - social.ts: friends and who you follow; squad.ts: squads
 * - chores.ts: what happens by the clock
 * - router.ts: messages from the extension's pages; external.ts: messages from the website
 * - usage.ts: anonymous daily usage reports
 */
export default defineBackground(() => {
  // Listeners must be registered synchronously so events that wake the worker are delivered.
  browser.runtime.onMessage.addListener(onInternalMessage);
  browser.runtime.onMessageExternal?.addListener(onExternalMessage);
  // Whatever was going on when the browser closed is out of date.
  browser.runtime.onStartup.addListener(() => void doChores());

  browser.tabs.onUpdated.addListener((tabId, info, tab) => {
    if (info.status === "loading") void noteTabLoading(tabId);
    void noteTabUpdate(tabId, info, tab)
      .then(scheduleEvaluate)
      .then(() => paintTabs());
  });
  browser.tabs.onActivated.addListener(() => scheduleEvaluate());
  browser.tabs.onRemoved.addListener((tabId) => {
    void forgetOpenedTab(tabId).then(scheduleEvaluate);
  });
  browser.windows?.onFocusChanged.addListener((windowId) => {
    // Another app in front is not leaving the game.
    if (windowId !== browser.windows.WINDOW_ID_NONE) scheduleEvaluate();
  });

  // What could not be sent without a connection, above all that a visit is over.
  self.addEventListener("online", () => void evaluate().then(() => doChores()));

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === TICK_ALARM) void evaluate().then(() => doChores());
    else if (alarm.name === CHORES_ALARM) void doChores(true);
    else if (alarm.name === USAGE_ALARM) void sendPendingUsage();
  });

  const paintBadge = async () => showBadge(await getSquad());
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "session" && changes[SESSION_KEYS.openedTabs]) void paintTabs();
    if (area !== "local") return;
    if (PLAYING_DEPENDS_ON.some((key) => changes[key])) void paintTabs();
    if (changes[STORAGE_KEYS.squad]) void paintBadge();
    if (CHORES_DEPEND_ON.some((key) => changes[key])) void planChores();
  });

  void (async () => {
    await ensureAvatar();
    await paintBadge();
    await paintTabs();
    await planChores();
    void sendUnsent();
    await evaluate();
    await refreshMeIfStale();
    await ensureUsageAlarm().catch(() => undefined);
    await sendPendingUsage();
  })();
});
