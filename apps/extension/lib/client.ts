/**
 * UI-facing API of the extension core. Popup and library code should use only
 * this module, `lib/stores.ts` / `lib/hooks.ts`, and the pure helpers from
 * `@jamful/extension-core`. Everything here works from any extension page.
 *
 * All async functions reject with `JamfulClientError` (lib/user-facing-errors.ts),
 * whose `code` is an `ApiErrorCode` or one of the extension's own and whose `message`
 * is safe to show. Use `userFriendlyError(err, fallback)` for display.
 */
import { browser } from "wxt/browser";
import type {
  AddFriendResponse,
  DiscoverResponse,
  Me,
  OAuthProvider,
  RandomGame,
  Relation,
  SquadState,
  UsernameCheckResponse,
  UserPreview,
} from "@jamful/shared";
import type { LikeRecord } from "@jamful/extension-core";
import { IS_E2E_BUILD, SITE_ORIGIN } from "./build-flags";
import type {
  BackgroundMessageType,
  BackgroundParams,
  BackgroundReply,
  BackgroundResult,
  Here,
  PageEvent,
  PlaySource,
  RemovedLike,
} from "./messages";
import { openExtensionPage } from "./pages";
import { requestSocialConsent, requestStatsConsent } from "./permissions";
import type { EmailFlow, PeopleList, PeoplePage, PopupStart, SignedIn } from "./state";
import { SESSION_KEYS } from "./storage-keys";
import { accountStore } from "./stores";
import { JamfulClientError } from "./user-facing-errors";

/**
 * True when the current document is the toolbar popup, false when the same
 * page is open as a normal tab (e.g. E2E `popup.html?e2eTabId=`). For layout
 * only; `extension.getViews` reads no data and needs no permission. Defaults
 * to true if the API is unavailable.
 */
export function isToolbarPopup(): boolean {
  try {
    const views = browser.extension?.getViews?.({ type: "popup" });
    return Array.isArray(views) ? views.includes(globalThis as unknown as Window) : true;
  } catch {
    return true;
  }
}

// ---- Background transport --------------------------------------------------------

/** Send a typed message to the background and unwrap the reply. */
export async function callBackground<K extends BackgroundMessageType>(
  type: K,
  params: BackgroundParams<K>,
): Promise<BackgroundResult<K>> {
  let reply: BackgroundReply<BackgroundResult<K>> | undefined;
  try {
    reply = (await browser.runtime.sendMessage({ type, ...params })) as BackgroundReply<BackgroundResult<K>> | undefined;
  } catch {
    throw new JamfulClientError("unknown_error", "Jamful's background service didn't respond. Try again.");
  }
  if (!reply || typeof reply !== "object") {
    throw new JamfulClientError("unknown_error", "Jamful's background service didn't respond. Try again.");
  }
  if (!reply.ok) throw new JamfulClientError(reply.code, reply.message, reply.status);
  return reply.data;
}

// ---- Where you are, and going elsewhere ------------------------------------------

/** E2E builds only: `?e2eTabId=123` stands in for the tab the popup was opened on. */
function e2eTabIdFromLocation(): number | null {
  if (!IS_E2E_BUILD) return null;
  const raw = new URL(globalThis.location.href).searchParams.get("e2eTabId");
  const id = raw == null ? NaN : Number(raw);
  return Number.isInteger(id) && id >= 0 ? id : null;
}

/** The tab under the popup. */
export async function tabUnderPopup(): Promise<number | null> {
  const e2eId = e2eTabIdFromLocation();
  if (e2eId != null) return e2eId;
  try {
    return (await browser.tabs.query({ active: true, currentWindow: true }))[0]?.id ?? null;
  } catch {
    return null;
  }
}

export async function getHere(): Promise<Here | null> {
  const tabId = await tabUnderPopup();
  return tabId == null ? null : callBackground("jamful:here", { tabId });
}

/** Go to a random game. In a squad with someone, `setReady` instead. */
export async function goRandom(): Promise<{ url: string }> {
  return callBackground("jamful:random", { tabId: await tabUnderPopup(), fromPopup: isToolbarPopup() });
}

/** Open a game, or go to the tab it is already in. */
export function openGame(url: string, title: string, source: PlaySource): Promise<null> {
  return callBackground("jamful:open", { url, title, source, fromPopup: isToolbarPopup() });
}

/** Someone's public profile page. */
export function profileUrl(username: string): string {
  return `${SITE_ORIGIN}/u/${encodeURIComponent(username)}`;
}

/** These go to the tab the page is already in, if there is one. */
export async function openProfile(username: string): Promise<void> {
  await callBackground("jamful:open", { url: profileUrl(username), fromPopup: false });
}

/** Your own. The username may have only just been made. */
export async function openOwnProfile(): Promise<void> {
  const { me } = await accountStore.load();
  if (me) await openProfile(me.username);
}

/** The Games and People page. It reads which tab to show from `location.hash`, also on `hashchange`. */
export function openGames(tab?: "saved" | "discover"): Promise<void> {
  return openExtensionPage("library.html", tab);
}

export function openAvatar(): Promise<void> {
  return openExtensionPage("avatar.html");
}

/** The screen the website asked the popup to open on, once. Call when the popup opens. */
export async function takePopupStart(): Promise<PopupStart | null> {
  const start = (await browser.storage.session.get(SESSION_KEYS.popupStart))[SESSION_KEYS.popupStart];
  if (start) await browser.storage.session.remove(SESSION_KEYS.popupStart);
  return (start as PopupStart | undefined) ?? null;
}

/** The popup's Add friends, for pages that have none of their own. Call synchronously from the click handler. */
export async function openAddFriends(): Promise<void> {
  await allowSharing();
  await browser.storage.session.set({ [SESSION_KEYS.popupStart]: "friends" satisfies PopupStart });
  await openExtensionPage("popup.html");
}

/**
 * Friends, curating and following make an account on the server, without signing up. Firefox wants a yes
 * for that. Call synchronously from the click handler that leads to it. Rejects with `consent_required`.
 */
export async function allowSharing(): Promise<void> {
  if (!(await requestSocialConsent())) throw new JamfulClientError("consent_required", "Allow data sharing first.");
}

// ---- Saved games ("likes" in code) -----------------------------------------------------

/** Save the page you are on. */
export function likeHere(here: Here): Promise<LikeRecord> {
  return callBackground("jamful:like", { tabId: here.tabId });
}

/** Save a game you are not on, from Discover. */
export function likeGame({ url, title, genres, cover }: RandomGame): Promise<LikeRecord> {
  return callBackground("jamful:like-game", { url, title, genres, cover });
}

/** Remove a saved game. Returns what was removed, for undo with `restoreLike`. */
export function unlike(id: string): Promise<RemovedLike | null> {
  return callBackground("jamful:unlike", { id });
}

/** Undo `likeHere` or `likeGame`. */
export function undoLike(id: string): Promise<RemovedLike | null> {
  return callBackground("jamful:unlike", { id, undo: true });
}

/** Undo `unlike`, star included. */
export function restoreLike(removed: RemovedLike): Promise<LikeRecord> {
  return callBackground("jamful:restore-like", { removed });
}

export function pinLike(id: string, pinned: boolean): Promise<LikeRecord> {
  return callBackground("jamful:pin", { id, pinned });
}

/** The star. Resolves once the server has it. Call synchronously from the click handler. */
export async function curate(id: string, curated: boolean, since?: number | null): Promise<LikeRecord> {
  await allowSharing();
  return callBackground("jamful:curate", { id, curated, since });
}

/** Bring in changes from other computers. Call when the games page opens. No-op signed out. */
export function refreshSaved(): Promise<null> {
  return callBackground("jamful:refresh-saved", {});
}

/** Games curated by friends and people you follow. Needs an account. Ask again after saving one, for the next. */
export function getDiscover(): Promise<DiscoverResponse> {
  return callBackground("jamful:get-discover", {});
}

// ---- Account -----------------------------------------------------------------------

/** Re-fetch `Me` (updates `accountStore`). Null when there is no account. */
export function refreshMe(): Promise<Me | null> {
  return callBackground("jamful:refresh-me", {});
}

/**
 * Sign up or sign in: sends a 6-digit code. The pending step is in `emailFlowStore`,
 * so it survives the popup closing. Call synchronously from the submit handler.
 */
export async function startSignIn(email: string): Promise<EmailFlow> {
  await allowSharing();
  return callBackground("jamful:sign-in", { email });
}

export function confirmSignIn(code: string): Promise<SignedIn> {
  return callBackground("jamful:sign-in-code", { code });
}

export function cancelSignIn(): Promise<null> {
  return callBackground("jamful:sign-in-cancel", {});
}

/**
 * Sign in with Google, X or Bluesky in a tab; signed in, add it to the account.
 * `handle` is for an account that isn't on Bluesky's own host. Call synchronously from the click handler.
 */
export async function startOAuth(provider: OAuthProvider, handle?: string): Promise<null> {
  await allowSharing();
  return callBackground("jamful:oauth-start", { provider, handle });
}

/**
 * Finish a sign-in when the popup is opened on the page it ended on. Call when
 * the popup opens. Null when there is nothing to finish.
 */
export async function claimOAuth(): Promise<SignedIn | null> {
  const tabId = await tabUnderPopup();
  return tabId == null ? null : callBackground("jamful:oauth-claim", { tabId });
}

/** Rejects with `only_sign_in` when it is the only way to sign in. */
export function disconnectBluesky(): Promise<Me> {
  return callBackground("jamful:disconnect-bluesky", {});
}

/** Live availability check (validates locally first). Debounce in the UI (~300 ms). */
export function checkUsername(name: string): Promise<UsernameCheckResponse> {
  return callBackground("jamful:check-username", { name });
}

/** Claim a custom username. */
export function claimUsername(username: string): Promise<Me> {
  return callBackground("jamful:claim-username", { username });
}

/** `packAvatar` output. Kept on this browser either way; rejects when the account's copy could not be sent. */
export function setAvatar(avatar: string): Promise<null> {
  return callBackground("jamful:set-avatar", { avatar });
}

/** Delete the server account. Saved games stay on this browser. */
export function deleteAccount(): Promise<null> {
  return callBackground("jamful:delete-account", {});
}

/** Forget the session on this browser only (saved games stay). */
export function signOut(): Promise<null> {
  return callBackground("jamful:sign-out", {});
}

// ---- Settings ----------------------------------------------------------------------

/** Hidden: friends stop seeing what you play at once. */
export function setHidden(hidden: boolean): Promise<Me> {
  return callBackground("jamful:set-hidden", { hidden });
}

/**
 * Usage stats on or off (`settingsStore.usageSharing`). Off deletes what was not yet sent.
 * Call synchronously from the click handler: Firefox asks too, and a no there turns them off again.
 */
export async function setUsageSharing(enabled: boolean): Promise<void> {
  const allowed = enabled ? requestStatsConsent() : Promise.resolve(true);
  // Kept without waiting, as the popup can close while Firefox asks. Nothing is sent before it has a yes.
  await callBackground("jamful:set-usage-sharing", { enabled });
  if (!(await allowed)) await callBackground("jamful:set-usage-sharing", { enabled: false });
}

/** For the stats: something done on this page that the background would not know of. */
export function note(event: PageEvent, detail?: string): void {
  void callBackground("jamful:page-event", { event, detail }).catch(() => undefined);
}

// ---- People --------------------------------------------------------------------------

/** Load friends and what they are playing. No-op without an account, or if just done. */
export function refreshSocial(): Promise<null> {
  return callBackground("jamful:refresh-social", {});
}

/** The next page of friends, or of people you follow, if there is one. */
export function loadMorePeople(list: PeopleList): Promise<null> {
  return callBackground("jamful:more-people", { list });
}

/** Those on a list with `words` in their username, a page at a time. */
export function searchPeople(list: PeopleList, words: string, after?: string): Promise<PeoplePage> {
  return callBackground("jamful:search-people", { list, words, after });
}

/** Someone by exact username, and what you are to them. Rejects with `user_not_found`. */
export function findPerson(username: string): Promise<{ user: UserPreview; relation: Relation }> {
  return callBackground("jamful:find-person", { username });
}

export function follow(username: string): Promise<UserPreview> {
  return callBackground("jamful:follow", { username });
}

export function unfollow(userId: string): Promise<null> {
  return callBackground("jamful:unfollow", { userId });
}

/** With their code, as typed. Both are friends at once. */
export function addFriend(code: string): Promise<AddFriendResponse> {
  return callBackground("jamful:add-friend", { code });
}

export function removeFriend(userId: string): Promise<null> {
  return callBackground("jamful:remove-friend", { userId });
}

/** Your own. */
export function getFriendCode(): Promise<string> {
  return callBackground("jamful:get-friend-code", {});
}

// ---- Squad -----------------------------------------------------------------------------
// The new state also lands in `squadStore`, and the game opens by itself when the squad moves.

/** `useSquad` does this for you. */
export function syncSquad(): Promise<SquadState> {
  return callBackground("jamful:squad-sync", { fromPopup: isToolbarPopup() });
}

/** Starts a squad when you have none, on the game you are on. */
export async function inviteToSquad(userId: string): Promise<SquadState> {
  return callBackground("jamful:squad-invite", { userId, tabId: await tabUnderPopup() });
}

export async function joinSquad(squadId: string): Promise<SquadState> {
  return callBackground("jamful:squad-join", { squadId, tabId: await tabUnderPopup(), fromPopup: isToolbarPopup() });
}

export function declineSquad(squadId: string): Promise<SquadState> {
  return callBackground("jamful:squad-decline", { squadId });
}

export function leaveSquad(): Promise<SquadState> {
  return callBackground("jamful:squad-leave", {});
}

/** Random game in a squad: ready for the next one, or not after all. */
export async function setReady(ready: boolean): Promise<SquadState> {
  return callBackground("jamful:squad-ready", { ready, tabId: await tabUnderPopup(), fromPopup: isToolbarPopup() });
}
