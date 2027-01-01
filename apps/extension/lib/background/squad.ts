/**
 * The squad: friends playing the same game together (background only).
 *
 * The server holds it; this browser asks how it stands (`syncSquad`) and goes
 * along when it moves. Every answer goes through one queue, so that two of them
 * cannot both follow the same move, and an old one cannot overwrite a newer.
 */
import { browser, type Browser } from "wxt/browser";
import { isJamfulApiError } from "@jamful/extension-api";
import type { Squad, SquadGame, SquadState } from "@jamful/shared";
import { isSendable } from "../sendable";
import { SESSION_KEYS, STORAGE_KEYS } from "../storage-keys";
import { coerceFollowedMove, type FollowedMove, type SquadSnapshot } from "../state";
import { userFriendlyError } from "../user-facing-errors";
import { apiClient } from "./api";
import { goFrom, goInNewTab, goInTab, type Target } from "./go";
import { readLikes } from "./likes";
import { BgError, createQueue, getAccountId, getSquad, getStored, setStored } from "./storage";
import { record } from "./stats";
import { focusedTab, focusTab, gameInTab, rememberTabOn, tabsOn } from "./tabs";

/** Where someone pressed the button. Null when nobody did. */
export type Pressed = { tabId: number | null; fromPopup: boolean } | null;

const INVITE_GONE = "That invite is gone.";

const queue = createQueue();
let syncing: Promise<SquadState> | null = null;
let syncedAt = 0;

/** `watching`: the popup is open, and stays so when the squad moves. */
export function syncSquad(watching = false): Promise<SquadState> {
  syncing ??= ask(async () => apiClient().syncSquad(await isPresent()), null, watching).finally(() => {
    syncing = null;
  });
  return syncing;
}

/** The popup and two alarms can all ask for a sync at about the same time. */
export async function syncSquadIfOlderThan(ms: number): Promise<void> {
  if (Date.now() - syncedAt >= ms) await syncSquad();
}

export async function inviteToSquad(userId: string, tabId: number | null): Promise<SquadState> {
  const tab = tabId == null ? undefined : await browser.tabs.get(tabId).catch(() => undefined);
  const here = await gameInTab(tab, await readLikes());
  const url = here && isSendable(here.url) ? here.url : undefined;
  return ask(() => apiClient().inviteToSquad({ user_id: userId, ...(url ? { url } : {}) }), { tabId, fromPopup: false });
}

export function joinSquad(squadId: string, pressed: Pressed): Promise<SquadState> {
  const join = () =>
    apiClient()
      .joinSquad(squadId)
      .catch((error: unknown) => {
        throw isJamfulApiError(error, "not_found") ? new BgError("squad_invite_gone", INVITE_GONE) : error;
      });
  return ask(join, pressed);
}

export function declineSquad(squadId: string): Promise<SquadState> {
  return ask(() => apiClient().declineSquad(squadId), null);
}

export function leaveSquad(): Promise<SquadState> {
  return ask(() => apiClient().leaveSquad(), null);
}

export async function setReady(ready: boolean, pressed: Pressed): Promise<SquadState> {
  // As it was when they pressed: a move that is only now coming in must not take this as ready for the next.
  const { squad } = await getSquad();
  if (!squad) throw new BgError("not_in_squad");
  return ask(() => apiClient().setSquadReady({ ready, moves: squad.moves }), pressed);
}

/** Signing out: tell the others now, rather than have them wait. */
export async function leaveQuietly(): Promise<void> {
  if ((await getSquad()).squad) await apiClient().leaveSquad().catch(() => undefined);
}

function ask(request: () => Promise<SquadState>, pressed: Pressed, watching = false): Promise<SquadState> {
  return queue(async () => {
    const account = await getAccountId();
    if (!account) throw new BgError("no_account");
    let state: SquadState;
    try {
      state = await request();
    } catch (error) {
      if ((await getAccountId()) === account) {
        await store({ ...(await getSquad()), error: userFriendlyError(error, "Couldn't load your squad. Try again.") });
      }
      throw error;
    }
    // They may have signed out, or in as someone else, meanwhile.
    if ((await getAccountId()) !== account) throw new BgError("no_account");
    syncedAt = Date.now();
    // Without a tab to open the game in, being in the squad still counts.
    await follow(state.squad, pressed, watching).catch(() => undefined);
    await store({ squad: state.squad, invite: state.invite, error: null });
    return state;
  });
}

async function store(next: SquadSnapshot): Promise<void> {
  if (JSON.stringify(next) !== JSON.stringify(await getSquad())) await setStored({ [STORAGE_KEYS.squad]: next });
}

// ---- Going along ---------------------------------------------------------------

/** Open the squad's game when it has moved since this browser last followed it. Out of a squad, tabs are left alone. */
async function follow(squad: Squad | null, pressed: Pressed, watching: boolean): Promise<void> {
  const last = coerceFollowedMove(await getStored(STORAGE_KEYS.followedMove));
  if (!squad) {
    if (last) await setStored({ [STORAGE_KEYS.followedMove]: null });
    return;
  }
  const { id, moves, game } = squad;
  const same = last?.squadId === id;
  // A squad started away from any game can get its first one without a move.
  if (same && moves <= last.moves && (last.url || !game)) return;
  // Noted before going, so nothing can make it go twice.
  const next: FollowedMove = { squadId: id, moves, url: game?.url ?? null };
  await setStored({ [STORAGE_KEYS.followedMove]: next });
  if (!game) return;
  record("squad_moved", { size: squad.members.length }, game.url);
  const had = same && last.url ? await tabWith(last.url) : null;
  const tabId = await goTogether(game, had, pressed, watching);
  if (tabId != null) await browser.storage.session.set({ [SESSION_KEYS.squadTab]: tabId });
}

/** The tab the game ends up in. */
async function goTogether(
  game: SquadGame,
  had: Browser.tabs.Tab | null,
  pressed: Pressed,
  watching: boolean,
): Promise<number | null> {
  const open = had ? null : await tabWith(game.url, pressed?.tabId);
  const target: Target = { ...game, source: "squad" };
  if (had) await goInTab(had.id!, target);
  else if (open) await rememberTabOn(open, game.url, game.title);
  const tab = had ?? open;
  if (tab) {
    // They pressed a button to get there, on another tab.
    if (pressed && pressed.tabId !== tab.id) await focusTab(tab);
    return tab.id!;
  }
  const from =
    pressed?.tabId != null ? await browser.tabs.get(pressed.tabId).catch(() => undefined) : await focusedTab();
  // Only in the tab they pressed the button on; otherwise next to whatever they are looking at.
  if (!pressed) return goInNewTab(from, target, watching);
  return goFrom(from, target, pressed.fromPopup, await readLikes());
}

/** A tab with this game: the one the squad was sent to, else `preferred`, else any. */
async function tabWith(url: string, preferred?: number | null): Promise<Browser.tabs.Tab | null> {
  const tabs = await tabsOn(url);
  const sent = await squadTabId();
  return tabs.find((t) => t.id === sent) ?? tabs.find((t) => t.id === preferred) ?? tabs[0] ?? null;
}

async function squadTabId(): Promise<number | null> {
  const id = (await browser.storage.session.get(SESSION_KEYS.squadTab))[SESSION_KEYS.squadTab];
  return typeof id === "number" ? id : null;
}

/**
 * The squad's game is open in some tab, or it has none yet. In doubt it counts as open: being
 * dropped from the squad in the middle of a game is worse than being shown there a while longer.
 */
async function isPresent(): Promise<boolean> {
  const { squad } = await getSquad();
  return !squad?.game || (await tabsOn(squad.game.url, true)).length > 0;
}
