import { browser } from "wxt/browser";
import { refreshMeIfStale } from "../lib/background/account";
import { reconcilePermissions } from "../lib/background/likes";
import { onExternalMessage, onInternalMessage } from "../lib/background/router";
import { getFriendsCache, getMuted } from "../lib/background/storage";
import { forgetOpenedTab, noteTabUpdate } from "../lib/background/tabs";
import { ensureUsageAlarm, sendPendingUsage, USAGE_ALARM } from "../lib/background/usage";
import { evaluate, scheduleEvaluate, TICK_ALARM } from "../lib/background/visit";
import { STORAGE_KEYS } from "../lib/storage-keys";
import { showRequests } from "../lib/toolbar-icon";

/**
 * Background: the single writer of extension storage.
 * - Which game a tab is on: lib/background/tabs.ts
 * - Being on it (play time, telling the server): lib/background/visit.ts
 * - Next, and opening games: lib/background/go.ts
 * - Likes and site permissions: lib/background/likes.ts
 * - Account: lib/background/account.ts; friends: lib/background/social.ts
 * - Messages from pages and the website: lib/background/router.ts
 * - Anonymous daily usage reports: lib/background/usage.ts
 */
export default defineBackground(() => {
  // Listeners must be registered synchronously so events that wake the worker are delivered.
  browser.runtime.onMessage.addListener(onInternalMessage);
  browser.runtime.onMessageExternal?.addListener(onExternalMessage);

  browser.tabs.onUpdated.addListener((tabId, info, tab) => {
    void noteTabUpdate(tabId, info, tab).then(scheduleEvaluate);
  });
  browser.tabs.onActivated.addListener(() => scheduleEvaluate());
  browser.tabs.onRemoved.addListener((tabId) => {
    void forgetOpenedTab(tabId).then(scheduleEvaluate);
  });
  browser.windows?.onFocusChanged.addListener((windowId) => {
    // Another app in front is not leaving the game.
    if (windowId !== browser.windows.WINDOW_ID_NONE) scheduleEvaluate();
  });

  // The popup can close while the browser asks for a permission, so changes are handled here.
  const onPermissions = () => void reconcilePermissions().then(() => evaluate());
  browser.permissions.onAdded.addListener(onPermissions);
  browser.permissions.onRemoved.addListener(onPermissions);

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === TICK_ALARM) void evaluate();
    else if (alarm.name === USAGE_ALARM) void sendPendingUsage();
  });

  const paintRequests = async () => {
    const muted = new Set((await getMuted()).map((m) => m.id));
    const requests = (await getFriendsCache()).data?.incoming ?? [];
    await showRequests(requests.filter((r) => !muted.has(r.user.id)).length);
  };
  browser.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && (changes[STORAGE_KEYS.friendsCache] || changes[STORAGE_KEYS.muted])) void paintRequests();
  });

  void (async () => {
    await paintRequests();
    await reconcilePermissions().catch(() => undefined);
    await evaluate();
    await refreshMeIfStale();
    await ensureUsageAlarm().catch(() => undefined);
    await sendPendingUsage();
  })();
});
