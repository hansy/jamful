/** Going to games: Next, and opening one from the shelf or a friend (background only). */
import { browser, type Browser } from "wxt/browser";
import { NEXT_SEEN_MAX, normalizeGameUrl, normalizeRegistryUrl, pickNext, urlIsUnder } from "@jamful/extension-core";
import { curatedGames, findRegistryGame, type RegistryGame } from "../bundled-games";
import { STORAGE_KEYS } from "../storage-keys";
import { readLikes } from "./likes";
import { BgError, getStored, setStored } from "./storage";
import { gameInTab, rememberOpenedTab } from "./tabs";
import { evaluate } from "./visit";

const BLANK = /^(about:(blank|newtab|home)|(chrome|edge|brave|vivaldi|opera):\/\/(newtab|new-tab-page|startpage)|favorites:)/;

/** Games by address: several games can share a host, and so an id. */
const nextGames = new Map<string, RegistryGame>();
for (const game of curatedGames) {
  const url = normalizeRegistryUrl(game.url);
  if (url?.startsWith("https://")) nextGames.set(url, game);
}

/**
 * Browsers close the popup when another tab comes to the front, so it is opened
 * again there. Where an extension may not do that, it takes a click.
 */
function popupBack(windowId: number): void {
  setTimeout(() => void browser.action.openPopup({ windowId }).catch(() => undefined), 250);
}

async function send(
  tab: Browser.tabs.Tab | undefined,
  inPlace: boolean,
  url: string,
  title: string,
  fromPopup: boolean,
): Promise<void> {
  if (inPlace && tab?.id != null) {
    // Remembered first, so the page's own load events already belong to this game.
    await rememberOpenedTab(tab.id, url, title);
    await browser.tabs.update(tab.id, { url });
  } else {
    const created = await browser.tabs.create({
      url,
      active: true,
      ...(tab?.windowId != null ? { windowId: tab.windowId, index: tab.index + 1 } : {}),
    });
    if (created.id != null) await rememberOpenedTab(created.id, url, title);
    if (fromPopup) popupBack(created.windowId);
  }
  void evaluate();
}

/**
 * Go to another game. Replaces the page only when it is already a game or an
 * empty tab; anything else the user has open is left alone. Chrome does not
 * say which of its own pages a tab shows, so there a new tab opens.
 */
export async function goNext(tabId: number | null, fromPopup = false): Promise<{ url: string }> {
  const tab = tabId == null ? undefined : await browser.tabs.get(tabId).catch(() => undefined);
  const here = await gameInTab(tab, await readLikes());
  const stored = await getStored(STORAGE_KEYS.seenGames);
  const seen = Array.isArray(stored) ? (stored as string[]) : [];
  const url = pickNext([...nextGames.keys()], seen, here?.url ?? null, Date.now());
  if (!url) throw new BgError("not_found");
  await setStored({ [STORAGE_KEYS.seenGames]: [...seen.filter((s) => s !== url), url].slice(-NEXT_SEEN_MAX) });
  await send(tab, here != null || BLANK.test(tab?.url ?? ""), url, nextGames.get(url)!.name, fromPopup);
  return { url };
}

/** Open a game, or go to the tab it is already in when Jamful can see that. */
export async function openGame(raw: string, fromPopup = false): Promise<null> {
  const target = normalizeGameUrl(raw);
  if (!target) throw new BgError("invalid_request");
  const tabs = await browser.tabs.query({}).catch(() => [] as Browser.tabs.Tab[]);
  const likes = await readLikes();
  for (const tab of tabs) {
    if (tab.id == null || tab.incognito) continue;
    const there = await gameInTab(tab, likes);
    if (!there || !urlIsUnder(there.url, target.url)) continue;
    await browser.tabs.update(tab.id, { active: true });
    await browser.windows?.update(tab.windowId, { focused: true }).catch(() => undefined);
    if (fromPopup) popupBack(tab.windowId);
    return null;
  }
  const like = likes.find((l) => l.url === target.url);
  await send(undefined, false, target.url, like?.title ?? findRegistryGame(target.url)?.name ?? target.hostname, fromPopup);
  return null;
}
