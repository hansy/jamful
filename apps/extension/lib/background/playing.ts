/** Which tabs have an amber toolbar button: those on a game friends can see you play (background only). */
import { browser } from "wxt/browser";
import { SESSION_KEYS } from "../storage-keys";
import { showPlaying } from "../toolbar-icon";
import { readLikes } from "./likes";
import { createQueue } from "./storage";
import { gameInTab } from "./tabs";
import { friendsMaySee, isShown } from "./visit";

const KEY = SESSION_KEYS.amberTabs;
const queue = createQueue();

/** The game each amber tab's button names. "" when the browser may have made it grey since. */
type AmberTabs = Record<string, string>;

const read = async () => ((await browser.storage.session.get(KEY))[KEY] as AmberTabs | undefined) ?? {};

export function paintTabs(): Promise<void> {
  return queue(async () => {
    const [before, likes, visible] = await Promise.all([read(), readLikes(), friendsMaySee()]);
    const tabs = await browser.tabs.query({}).catch(() => []);
    const after: AmberTabs = {};
    for (const tab of tabs) {
      if (tab.id == null) continue;
      const like = visible ? (await gameInTab(tab, likes))?.like : null;
      const game = like && isShown(like) ? like.title : null;
      if (game !== (before[tab.id] ?? null)) {
        // It may have closed meanwhile.
        const painted = await showPlaying(tab.id, game).then(() => true, () => false);
        if (!painted) continue;
      }
      if (game) after[tab.id] = game;
    }
    if (JSON.stringify(after) !== JSON.stringify(before)) await browser.storage.session.set({ [KEY]: after });
  });
}

/** Browsers take a tab's own button away when it loads another page. */
export function noteTabLoading(tabId: number): Promise<void> {
  return queue(async () => {
    const tabs = await read();
    if (tabs[tabId]) await browser.storage.session.set({ [KEY]: { ...tabs, [tabId]: "" } });
  });
}
