/** Going to games: Random game, and opening one from the games page or a friend (background only). */
import { browser, type Browser } from "wxt/browser";
import {
  cleanTitle,
  normalizeGameUrl,
  pickRandom,
  RANDOM_SEEN_MAX,
  type LikeRecord,
} from "@jamful/extension-core";
import { RANDOM_BATCH, type GameFacts, type RandomGame } from "@jamful/shared";
import { SITE_ORIGIN } from "../build-flags";
import type { PlaySource } from "../messages";
import { STORAGE_KEYS } from "../storage-keys";
import { apiClient } from "./api";
import { readLikes } from "./likes";
import { BgError, createQueue, getStored, setStored } from "./storage";
import { focusTab, gameInTab, rememberOpenedTab, tabsOn } from "./tabs";
import { evaluate } from "./visit";

const BLANK = /^(about:(blank|newtab|home)|(chrome|edge|brave|vivaldi|opera):\/\/(newtab|new-tab-page|startpage)|favorites:)/;

/**
 * Browsers close the popup when another tab comes to the front, so it is opened
 * again there. Where an extension may not do that, it takes a click.
 */
function popupBack(windowId: number): void {
  setTimeout(() => void browser.action.openPopup({ windowId }).catch(() => undefined), 250);
}

export type Target = { url: string; title: string; facts?: GameFacts; source: PlaySource };

/** Replace the page in this tab. */
export async function goInTab(tabId: number, target: Target): Promise<void> {
  // Remembered first, so the page's own load events already belong to this game.
  await rememberOpenedTab(tabId, target);
  await browser.tabs.update(tabId, { url: target.url });
  void evaluate();
}

/** Open a new tab, next to `beside` when there is one. */
export async function goInNewTab(
  beside: Browser.tabs.Tab | undefined,
  target: Target,
  fromPopup: boolean,
  page = false,
): Promise<number | null> {
  const tab = await browser.tabs.create({
    url: target.url,
    active: true,
    ...(beside?.windowId != null ? { windowId: beside.windowId, index: beside.index + 1 } : {}),
  });
  if (tab.id != null) await rememberOpenedTab(tab.id, target, page);
  if (fromPopup) popupBack(tab.windowId);
  void evaluate();
  return tab.id ?? null;
}

/**
 * Go to a game from this tab. Replaces the page only when it is already a game
 * or an empty tab; anything else the user has open is left alone. Chrome does
 * not say which of its own pages a tab shows, so there a new tab opens.
 * Returns the tab the game is in.
 */
export async function goFrom(
  tab: Browser.tabs.Tab | undefined,
  target: Target,
  fromPopup: boolean,
  likes: readonly LikeRecord[],
): Promise<number | null> {
  if (tab?.id != null && (BLANK.test(tab.url ?? "") || (await gameInTab(tab, likes)))) {
    await goInTab(tab.id, target);
    return tab.id;
  }
  return goInNewTab(tab, target, fromPopup);
}

type RandomBatch = { games: RandomGame[]; fetchedAt: number };

/** How long a game that is no longer approved can still come up. */
const BATCH_MS = 60 * 60_000;

/**
 * Pick from the games at hand, and ask the server for others when those are old or have all been
 * seen. Without a connection the old ones do.
 */
async function pickGame(seen: readonly string[], current: string | null): Promise<RandomGame | null> {
  const batch = (await getStored(STORAGE_KEYS.randomGames)) as RandomBatch | undefined;
  const pick = (games: readonly RandomGame[]) => {
    const url = pickRandom(games.map((g) => g.url), seen, current);
    return games.find((g) => g.url === url) ?? null;
  };
  const held = batch && pick(batch.games);
  // A short batch is all there is.
  const more = !held || (batch.games.length >= RANDOM_BATCH && seen.includes(held.url));
  if (!more && Date.now() - batch.fetchedAt < BATCH_MS) return held;
  try {
    const games = await apiClient().getRandomGames();
    await setStored({ [STORAGE_KEYS.randomGames]: { games, fetchedAt: Date.now() } satisfies RandomBatch });
    return pick(games);
  } catch (error) {
    if (held) return held;
    throw error;
  }
}

export async function goRandom(tabId: number | null, fromPopup: boolean): Promise<{ url: string }> {
  const tab = tabId == null ? undefined : await browser.tabs.get(tabId).catch(() => undefined);
  const likes = await readLikes();
  const here = await gameInTab(tab, likes);
  const stored = await getStored(STORAGE_KEYS.seenGames);
  const seen = Array.isArray(stored) ? (stored as string[]) : [];
  const game = await pickGame(seen, here?.url ?? null);
  if (!game) throw new BgError("no_random_game");
  const { url, title, genres, cover } = game;
  await setStored({ [STORAGE_KEYS.seenGames]: [...seen.filter((s) => s !== url), url].slice(-RANDOM_SEEN_MAX) });
  await goFrom(tab, { url, title, facts: { genres, cover }, source: "random" }, fromPopup, likes);
  return { url };
}

/** One after the other, so that a double click finds the tab of the first. */
const queue = createQueue();

/** Open a game or a page of the website, or go to the tab it is already in when Jamful can see that. */
export function openGame(raw: string, title: string | undefined, fromPopup: boolean, source: PlaySource = "direct"): Promise<void> {
  return queue(() => open(raw, title, fromPopup, source));
}

async function open(raw: string, title: string | undefined, fromPopup: boolean, source: PlaySource): Promise<void> {
  const target = normalizeGameUrl(raw);
  if (!target) throw new BgError("invalid_request");
  const { url, hostname } = target;
  const there = (await tabsOn(url))[0];
  if (there) {
    await focusTab(there);
    if (fromPopup) popupBack(there.windowId);
    return;
  }
  const known = (await readLikes()).find((l) => l.url === url)?.title;
  const to: Target = { url, title: known ?? cleanTitle(title, hostname), source };
  await goInNewTab(undefined, to, fromPopup, target.origin === SITE_ORIGIN);
}
