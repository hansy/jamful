/**
 * Which game a tab is on (background only).
 *
 * Jamful has no `tabs` permission, and never asks for access to a
 * site, so a tab's address is readable only after the user clicks the Jamful
 * button there. For the tabs Jamful itself sent to a game it remembers which
 * one, and forgets it when the tab moves on.
 */
import { browser, type Browser } from "wxt/browser";
import { matchLike, normalizeGameUrl, urlIsUnder, type LikeRecord } from "@jamful/extension-core";
import type { GameFacts } from "@jamful/shared";
import type { PlaySource } from "../messages";
import { SESSION_KEYS } from "../storage-keys";
import { createQueue } from "./storage";

const KEY = SESSION_KEYS.openedTabs;
/**
 * A page that comes this soon after the game's first is the game redirecting, not the user leaving:
 * while the first is still loading, or right after.
 */
const REDIRECT_MS = 5_000;
const REDIRECT_AFTER_LOAD_MS = 1_000;

/** A tab Jamful sent to a game, or to a page of its own website. */
type OpenedTab = {
  url: string;
  title: string;
  /** What the server said of the game, if it did. */
  facts?: GameFacts;
  source: PlaySource;
  /** Not a game, only remembered so that opening it again goes to the same tab. */
  page: boolean;
  /** When the page arrived. Until then the tab still shows the page before it. */
  landedAt: number | null;
  /** When it had loaded. */
  loadedAt: number | null;
  /** Host the game really runs on, once readable (some games redirect elsewhere). */
  host: string | null;
  /** Another page came whose address can't be read: one more of the game's own, or the user has left. */
  strayed: boolean;
};
type OpenedTabs = Record<string, OpenedTab>;

export type TabGame = {
  /** The game's own address. */
  url: string;
  title: string;
  facts: GameFacts | null;
  like: LikeRecord | null;
  source: PlaySource;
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

export function rememberOpenedTab(
  tabId: number,
  { url, title, facts, source }: { url: string; title: string; facts?: GameFacts; source: PlaySource },
  page = false,
): Promise<void> {
  return change(tabId, () => ({ url, title, facts, source, page, landedAt: null, loadedAt: null, host: null, strayed: false }));
}

/** The user went to this game themselves. Remembered too, for when its address can no longer be read. */
export function rememberTabOn(tab: Browser.tabs.Tab, url: string, title: string): Promise<void> {
  const host = normalizeGameUrl(tab.url)?.hostname ?? null;
  return change(tab.id!, (opened) => opened ?? { url, title, source: "direct", page: false, landedAt: 0, loadedAt: 0, host, strayed: false });
}

export function forgetOpenedTab(tabId: number): Promise<void> {
  return change(tabId, () => undefined);
}

/**
 * A tab changed. With a readable address, the address says whether the tab has
 * left its game. Without one, browsers still give away that something changed
 * while a page loads: Safari that it was the address, Chrome and Firefox only
 * that it was the title or icon. That is a different page, or now and then in
 * Chrome a reload. If the last address could be read it is another site, since
 * the right to read it lasts for the whole site. If not, there is no telling
 * (`strayed`), and the next click on Jamful puts it right.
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
    const loadedAt = info.status === "complete" ? now : null;
    if (opened.landedAt == null) return { ...opened, landedAt: now, loadedAt, host };
    if (mayRedirect(opened, now)) return { ...opened, loadedAt: loadedAt ?? (replaced ? null : opened.loadedAt), host };
    if (!url) return !replaced ? opened : opened.host == null ? { ...opened, strayed: true } : undefined;
    return readAt(url, opened);
  });
}

/** The user clicked Jamful on this tab, which lets its address be read. */
export async function noteTabSeen(tab: Browser.tabs.Tab): Promise<void> {
  const { id, url } = tab;
  if (id == null || !url) return;
  await change(id, (opened) =>
    opened?.landedAt == null || mayRedirect(opened, Date.now()) ? opened : readAt(url, opened),
  );
}

function mayRedirect({ landedAt, loadedAt, strayed }: OpenedTab, now: number): boolean {
  if (strayed || landedAt == null || now - landedAt >= REDIRECT_MS) return false;
  return loadedAt == null || now - loadedAt < REDIRECT_AFTER_LOAD_MS;
}

/** What is known of a tab once its address is. Undefined when it is not on its game any more. */
function readAt(url: string, opened: OpenedTab): OpenedTab | undefined {
  const host = normalizeGameUrl(url)?.hostname ?? null;
  const here = opened.host === host && !opened.strayed ? opened : { ...opened, host, strayed: false };
  if (urlIsUnder(url, opened.url)) return here;
  if (host === normalizeGameUrl(opened.url)?.hostname) return undefined;
  if (opened.host == null && !opened.strayed) return here;
  return host === opened.host ? here : undefined;
}

export async function gameInTab(
  tab: Browser.tabs.Tab | undefined,
  likes: readonly LikeRecord[],
): Promise<TabGame | null> {
  if (!tab || tab.id == null || tab.incognito) return null;
  const known = (await read())[tab.id];
  const opened = known?.page || known?.strayed ? undefined : known;
  const arriving = opened != null && opened.landedAt == null;
  for (const page of [arriving ? undefined : tab.url, opened?.url]) {
    if (!page) continue;
    const like = matchLike(page, likes);
    if (!like) continue;
    const { url, title, genres, cover } = like;
    return { url, title, facts: { genres, cover }, like, source: opened?.url === url ? opened.source : "direct" };
  }
  return opened
    ? { url: opened.url, title: opened.title, facts: opened.facts ?? null, like: null, source: opened.source }
    : null;
}

/** Tabs on this address or below it, on their way there included. As far as Jamful can see; `orStrayed` when it can't. */
export async function tabsOn(url: string, orStrayed = false): Promise<Browser.tabs.Tab[]> {
  const [tabs, opened] = await Promise.all([browser.tabs.query({}).catch(() => [] as Browser.tabs.Tab[]), read()]);
  return tabs.filter((tab) => {
    if (tab.id == null || tab.incognito) return false;
    const sent = opened[tab.id];
    if (sent && urlIsUnder(sent.url, url) && (orStrayed || !sent.strayed)) return true;
    return sent?.landedAt !== null && tab.url != null && urlIsUnder(tab.url, url);
  });
}

export async function focusTab(tab: Browser.tabs.Tab): Promise<void> {
  await browser.tabs.update(tab.id!, { active: true });
  await browser.windows?.update(tab.windowId, { focused: true }).catch(() => undefined);
}

/** The active tab of the window the user was last in. */
export async function focusedTab(): Promise<Browser.tabs.Tab | undefined> {
  try {
    return (await browser.tabs.query({ active: true, lastFocusedWindow: true }))[0];
  } catch {
    return undefined;
  }
}
