import { browser } from "wxt/browser";
import { refreshMe, refreshMeIfStale } from "../lib/background/account";
import {
  ensureSocialAlarms,
  FEED_ALARM,
  ME_REFRESH_ALARM,
  paintTab,
  refreshFeed,
  refreshToolbar,
} from "../lib/background/feed";
import { reconcilePermissions } from "../lib/background/likes";
import { addPendingIfAllowed } from "../lib/background/pending-add";
import { rememberAllowed } from "../lib/permissions";
import { forgetTabLook } from "../lib/toolbar-icon";
import { onExternalMessage, onInternalMessage } from "../lib/background/router";
import { evaluate, PLAY_TICK_ALARM, scheduleEvaluate } from "../lib/background/tracker";
import { LEGACY_STORAGE_KEYS, STORAGE_KEYS } from "../lib/storage-keys";
import { ensureUsageAlarm, sendPendingUsage, USAGE_ALARM } from "../lib/background/usage";

/**
 * Background: the single writer of extension storage.
 * - Play tracking + presence: lib/background/tracker.ts
 * - Likes writer + permission reconciliation: lib/background/likes.ts
 * - Account / X / email: lib/background/account.ts
 * - Feed, friends caches, toolbar: lib/background/feed.ts
 * - Messages from pages and the website: lib/background/router.ts
 * - Anonymous daily usage reports: lib/background/usage.ts
 */
export default defineBackground(() => {
  // Listeners must be registered synchronously so events that wake the worker are delivered.
  browser.runtime.onMessage.addListener(onInternalMessage);
  browser.runtime.onMessageExternal?.addListener(onExternalMessage);

  browser.tabs.onUpdated.addListener((tabId, info, tab) => {
    if (info.status === "loading" || info.status === "complete" || info.url != null) {
      // The toolbar button is repainted at once: a new page resets it to grey.
      void paintTab(tabId, tab.url);
      scheduleEvaluate();
    }
  });
  browser.tabs.onActivated.addListener(() => scheduleEvaluate());
  browser.tabs.onRemoved.addListener((tabId) => {
    forgetTabLook(tabId);
    scheduleEvaluate();
  });
  browser.windows.onFocusChanged.addListener((windowId) => {
    // Ignore WINDOW_ID_NONE (another app focused), as in v1: keep tracking the last focused window.
    if (windowId !== browser.windows.WINDOW_ID_NONE) scheduleEvaluate();
  });

  // A Chrome popup can close while the permission dialog is open, so permission
  // changes are reconciled here rather than in the popup.
  browser.permissions.onAdded.addListener((added) => {
    void rememberAllowed(added.origins);
    // A game waiting on this permission is added now; then every like's tracking is re-derived.
    void addPendingIfAllowed()
      .then(() => reconcilePermissions())
      .then(() => evaluate());
  });
  browser.permissions.onRemoved.addListener(() => {
    void reconcilePermissions().then(() => evaluate());
  });

  browser.alarms.onAlarm.addListener((alarm) => {
    if (alarm.name === PLAY_TICK_ALARM) void evaluate();
    else if (alarm.name === FEED_ALARM) void refreshFeed();
    else if (alarm.name === ME_REFRESH_ALARM) void refreshMe().catch(() => undefined);
    else if (alarm.name === USAGE_ALARM) void sendPendingUsage();
  });

  browser.storage.onChanged.addListener((changes, area) => {
    if (area !== "local") return;
    if (changes[STORAGE_KEYS.accessToken]) {
      void ensureSocialAlarms();
      void refreshToolbar();
      void evaluate({ forceHeartbeat: true });
    }
  });

  void (async () => {
    await browser.storage.local.remove([...LEGACY_STORAGE_KEYS]).catch(() => undefined);
    // Sites allowed before this was tracked still count as allowed before.
    await browser.permissions
      .getAll()
      .then((all) => rememberAllowed(all.origins))
      .catch(() => undefined);
    await reconcilePermissions().catch(() => undefined);
    await ensureSocialAlarms();
    await refreshToolbar();
    await refreshMeIfStale();
    await refreshFeed();
    await evaluate();
    await ensureUsageAlarm().catch(() => undefined);
    await sendPendingUsage();
  })();
});
