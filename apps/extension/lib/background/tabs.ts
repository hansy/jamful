/**
 * Which game a tab is on (background only).
 *
 * Jamful has no `tabs` permission, so a tab's address is readable only on a
 * site the user allowed, or after they click the Jamful button there. For the
 * tabs Jamful itself sent to a game it remembers which one, and forgets it when
 * the tab moves on.
 */
import { browser, type Browser } from "wxt/browser";
import { matchLike, normalizeGameUrl, normalizeRegistryUrl, urlIsUnder, type LikeRecord } from "@jamful/extension-core";
import { findRegistryGame, type RegistryGame } from "../bundled-games";
import { createQueue } from "./storage";

const KEY = "openedTabs";
/** Page loads this soon after the game's first are the game redirecting, not the user leaving. */
const REDIRECT_MS = 5_000;

/** A tab Jamful sent to a game. Lives in session storage, gone when the browser closes. */
type OpenedTab = {
  url: string;
  title: string;
  /** When the game's page arrived. Until then the tab still shows the page before it. */
  landedAt: number | null;
  /** Host the game really runs on, once readable (some games redirect elsewhere). */
  host: string | null;
};
type OpenedTabs = Record<string, OpenedTab>;

export type TabGame = {
  /** The game's own address: the like's, else the registry's. */
  url: string;
  title: string;
  registry: RegistryGame | null;
  like: LikeRecord | null;
};

const queue = createQueue();

async function read(): Promise<OpenedTabs> {
  return ((await browser.storage.session.get(KEY))[KEY] as OpenedTabs | undefined) ?? {};
}

function change(tabId: number, fn: (opened: OpenedTab | undefined) => OpenedTab | undefined): Promise<void> {
  return queue(async () => {
    const all = await read();
    const before = all[tabId];
    const after = fn(before);
    if (after === before) return;
    const { [tabId]: _, ...rest } = all;
    await browser.storage.session.set({ [KEY]: after ? { ...rest, [tabId]: after } : rest });
  });
}

export function rememberOpenedTab(tabId: number, url: string, title: string): Promise<void> {
  return change(tabId, () => ({ url, title, landedAt: null, host: null }));
}

export function forgetOpenedTab(tabId: number): Promise<void> {
  return change(tabId, () => undefined);
}

/**
 * A tab changed. With a readable address, the address says whether the tab has
 * left its game. Without one, browsers still give away that something changed
 * while a page loads: Safari that it was the address, Chrome and Firefox only
 * that it was the title or icon. That is a different page, or now and then in
 * Chrome a reload, and then being counted out is the better mistake: the next
 * click on Jamful puts it right.
 */
export async function noteTabUpdate(
  tabId: number,
  info: { status?: string; url?: string },
  tab: { url?: string; status?: string },
): Promise<void> {
  const replaced = tab.status === "loading" && (info.url === "" || Object.keys(info).length === 0);
  if (!info.url && !replaced && info.status !== "complete") return;
  const url = tab.url;
  const host = normalizeGameUrl(url)?.hostname ?? null;
  await change(tabId, (opened) => {
    if (!opened) return undefined;
    const now = Date.now();
    if (opened.landedAt == null) return { ...opened, landedAt: now, host };
    if (now - opened.landedAt < REDIRECT_MS) return host === opened.host ? opened : { ...opened, host };
    if (!url) return replaced ? undefined : opened;
    if (urlIsUnder(url, opened.url)) return opened;
    if (host === normalizeGameUrl(opened.url)?.hostname) return undefined;
    if (opened.host == null) return { ...opened, host };
    return host === opened.host ? opened : undefined;
  });
}

export async function gameInTab(
  tab: Browser.tabs.Tab | undefined,
  likes: readonly LikeRecord[],
): Promise<TabGame | null> {
  if (!tab || tab.id == null || tab.incognito) return null;
  const opened = (await read())[tab.id];
  const arriving = opened != null && opened.landedAt == null;
  for (const page of [arriving ? undefined : tab.url, opened?.url]) {
    if (!page) continue;
    const like = matchLike(page, likes);
    const registry = findRegistryGame(page);
    if (!like && !registry && page !== opened?.url) continue;
    const url = like?.url ?? (registry && normalizeRegistryUrl(registry.url)) ?? normalizeGameUrl(page)?.url;
    if (url) return { url, title: like?.title ?? registry?.name ?? opened?.title ?? url, registry, like };
  }
  return null;
}

/** The active tab of the window the user was last in. */
export async function focusedTab(): Promise<Browser.tabs.Tab | undefined> {
  try {
    return (await browser.tabs.query({ active: true, lastFocusedWindow: true }))[0];
  } catch {
    return undefined;
  }
}
