/**
 * UI-facing API of the extension core. Popup and library code should use only
 * this module, `lib/stores.ts` / `lib/hooks.ts`, and the pure helpers from
 * `@jamful/extension-core`. Everything here works from any extension page.
 *
 * All async functions reject with `JamfulClientError` (lib/user-facing-errors.ts),
 * whose `code` is an `ApiErrorCode` or `BackgroundErrorCode` and whose `message`
 * is safe to show. Use `userFriendlyError(err, fallback)` for display.
 */
import { browser } from "wxt/browser";
import type {
  FriendRequestPolicy,
  InviteResponse,
  Me,
  SendFriendRequestResponse,
  UsernameCheckResponse,
} from "@jamful/shared";
import { buildLikesExport, type LikePatch, type LikeRecord } from "@jamful/extension-core";
import { IS_E2E_BUILD } from "./build-flags";
import { blobToDataUrl, getCoverBlob } from "./covers";
import type {
  BackgroundMessageType,
  BackgroundParams,
  BackgroundReply,
  BackgroundResult,
  Here,
  ImportLikesResult,
  RemovedLike,
} from "./messages";
import { askConsentOnce, canTrackUrl, requestHostPermissions, requestSocialConsent } from "./permissions";
import type { EmailFlow, MutedPerson } from "./state";
import { likesStore } from "./stores";
import { JamfulClientError } from "./user-facing-errors";

export { requestSocialConsent } from "./permissions";

/**
 * True when play tracking can be enabled for this URL in this build: https
 * pages, plus localhost/127.0.0.1 in dev and E2E builds (read from the
 * manifest's host patterns). Plain http sites can be liked but not tracked.
 */
export { canTrackUrl } from "./permissions";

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

/** The tab the popup or panel is beside. */
export async function besideTabId(): Promise<number | null> {
  const e2eId = e2eTabIdFromLocation();
  if (e2eId != null) return e2eId;
  try {
    return (await browser.tabs.query({ active: true, currentWindow: true }))[0]?.id ?? null;
  } catch {
    return null;
  }
}

export async function getHere(): Promise<Here | null> {
  const tabId = await besideTabId();
  return tabId == null ? null : callBackground("jamful:here", { tabId });
}

/** Go to another game. MUST be called synchronously from the click handler (Firefox asks for consent once). */
export async function goNext(tabId: number | null): Promise<{ url: string }> {
  await askConsentOnce();
  return callBackground("jamful:next", { tabId, fromPopup: isToolbarPopup() });
}

/** Open a game, or go to the tab it is already in. */
export function openGame(url: string): Promise<null> {
  return callBackground("jamful:open", { url, fromPopup: isToolbarPopup() });
}

/** Open a page that is not a game in a new tab. */
export async function openUrl(url: string): Promise<void> {
  if (/^https?:\/\//i.test(url)) await browser.tabs.create({ url, active: true });
}

/** Your shelf (`library.html`), in a tab. */
export async function openShelf(): Promise<void> {
  await browser.tabs.create({ url: browser.runtime.getURL("/library.html" as never), active: true });
}

type SidePanel = { open(o: { windowId: number }): Promise<void> };
const sidePanel = (browser as unknown as { sidePanel?: SidePanel }).sidePanel;
const sidebarAction = (browser as unknown as { sidebarAction?: { open(): Promise<void> } }).sidebarAction;

/** Chrome and Firefox can keep Jamful open beside the page. Safari cannot. */
export const canOpenPanel = sidePanel != null || sidebarAction != null;

/** Call synchronously from a click handler. `windowId` comes from `currentWindowId()`, read beforehand. */
export function openPanel(windowId: number): Promise<void> {
  return sidePanel ? sidePanel.open({ windowId }) : (sidebarAction?.open() ?? Promise.resolve());
}

export async function currentWindowId(): Promise<number | null> {
  return (await browser.windows.getCurrent().catch(() => null))?.id ?? null;
}

// ---- Likes ---------------------------------------------------------------------------

/**
 * Like where you are. Never waits on a permission: the like is saved whatever
 * happens. Signed in, the browser is also asked whether Jamful may see this one
 * site, so friends can see you there when you come back on your own.
 * MUST be called synchronously from the click handler.
 */
export function likeHere(here: Here, signedIn: boolean): Promise<LikeRecord> {
  const saved = callBackground("jamful:like", { tabId: here.tabId });
  if (signedIn && here.page) void requestHostPermissions([here.page.url]);
  return saved;
}

/**
 * "Enable play tracking" for likes saved without permission. Call synchronously
 * from a click handler. Accepts several likes (one dialog), e.g. after an import.
 * Resolves true when granted.
 */
export function requestTrackingPermission(likes: Pick<LikeRecord, "url"> | ReadonlyArray<Pick<LikeRecord, "url">>): Promise<boolean> {
  const list = Array.isArray(likes) ? likes : [likes as Pick<LikeRecord, "url">];
  return requestHostPermissions(list.map((l) => l.url)).then(async (granted) => {
    if (granted) await callBackground("jamful:reconcile-permissions", {}).catch(() => null);
    return granted;
  });
}

/** All likes, most recently liked first (one-off read; subscribe with `likesStore`). */
export function getLikes(): Promise<LikeRecord[]> {
  return likesStore.load();
}

/**
 * Remove a like (and its cover); releases the origin permission if no other like
 * uses it. Returns what was removed so the UI can offer undo via `restoreLike`.
 */
export function unlike(id: string): Promise<RemovedLike | null> {
  return callBackground("jamful:unlike", { id });
}

/**
 * Undo `unlike`. Removing released the game's site permission if there was one,
 * so this asks for it back first (the browser returns a permission it granted
 * before without a prompt). MUST be called synchronously from the click handler.
 */
export function restoreLike(removed: RemovedLike): Promise<LikeRecord> {
  const url = removed.record?.url;
  const had = removed.record?.trackingEnabled === true;
  const permission = had && url && canTrackUrl(url) ? requestHostPermissions([url]) : Promise.resolve(false);
  return permission
    .then(() => callBackground("jamful:restore-like", { removed }))
    .then(async (like) => {
      await callBackground("jamful:reconcile-permissions", {}).catch(() => null);
      return like;
    });
}

/** Edit title, tags, pinned or the per-game "share with friends" switch. */
export function updateLike(id: string, patch: LikePatch): Promise<LikeRecord> {
  return callBackground("jamful:update-like", { id, patch });
}

/**
 * Build the export JSON (format `jamful-likes` v1). Covers are embedded as data
 * URLs unless `includeCovers` is false. Runs in the page.
 */
export async function exportLikesJson(opts: { includeCovers?: boolean } = {}): Promise<string> {
  const includeCovers = opts.includeCovers !== false;
  const likes = await likesStore.load();
  const items = await Promise.all(
    likes.map(async (record) => {
      let coverDataUrl: string | null = null;
      if (includeCovers && record.coverId) {
        const blob = await getCoverBlob(record.coverId).catch(() => null);
        coverDataUrl = blob ? await blobToDataUrl(blob) : null;
      }
      return { record, coverDataUrl };
    }),
  );
  return JSON.stringify(buildLikesExport(items, Date.now()), null, 2);
}

/** Export and trigger a file download (`jamful-likes-YYYY-MM-DD.json`). No extra permission needed. */
export async function downloadLikesExport(opts: { includeCovers?: boolean } = {}): Promise<void> {
  const json = await exportLikesJson(opts);
  const url = URL.createObjectURL(new Blob([json], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = `jamful-likes-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/**
 * Import an export file (JSON text or a File from `<input type="file">`).
 * Existing likes with the same URL are merged. New likes start without
 * tracking; `originsNeedingPermission` lists what `requestTrackingPermission` can ask for.
 */
export async function importLikes(input: string | Blob): Promise<ImportLikesResult> {
  const json = typeof input === "string" ? input : await input.text();
  return callBackground("jamful:import-likes", { json });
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
  if (!(await requestSocialConsent())) throw new JamfulClientError("consent_required", "Allow Jamful to share account data.");
  return callBackground("jamful:sign-in", { email });
}

export function confirmSignIn(code: string): Promise<Me> {
  return callBackground("jamful:sign-in-code", { code });
}

export function cancelSignIn(): Promise<null> {
  return callBackground("jamful:sign-in-cancel", {});
}

/** Live availability check (validates locally first). Debounce in the UI (~300 ms). */
export function checkUsername(name: string): Promise<UsernameCheckResponse> {
  return callBackground("jamful:check-username", { name });
}

/** Claim a custom username (requires `me.can_customize_username`). */
export function claimUsername(username: string): Promise<Me> {
  return callBackground("jamful:claim-username", { username });
}

/** "Who can send me requests". */
export function setFriendRequestPolicy(policy: FriendRequestPolicy): Promise<Me> {
  return callBackground("jamful:set-friend-policy", { policy });
}

/** Delete the server account. Likes stay on this browser. */
export function deleteAccount(): Promise<null> {
  return callBackground("jamful:delete-account", {});
}

/** Forget the session on this browser only (likes stay). */
export function signOut(): Promise<null> {
  return callBackground("jamful:sign-out", {});
}

// ---- Settings ----------------------------------------------------------------------

/** Invisible mode: stops presence immediately and never sends it while on. */
export function setInvisible(invisible: boolean): Promise<null> {
  return callBackground("jamful:set-invisible", { invisible });
}

/** Anonymous daily usage reports on or off (`settingsStore.usageSharing`). Off deletes what was not yet sent. */
export function setUsageSharing(enabled: boolean): Promise<null> {
  return callBackground("jamful:set-usage-sharing", { enabled });
}

// ---- People --------------------------------------------------------------------------

/** Hide someone in every chat, on this browser only. */
export function mute(person: MutedPerson): Promise<null> {
  return callBackground("jamful:mute", { person });
}

export function unmute(id: string): Promise<null> {
  return callBackground("jamful:unmute", { id });
}

export function report(userId: string, url: string, text?: string): Promise<null> {
  return callBackground("jamful:report", { userId, url, text });
}

/** Load friends and what they are playing. No-op without an account, or if just done. */
export function refreshSocial(looking = false): Promise<null> {
  return callBackground("jamful:refresh-social", { looking });
}

/** Send a request by exact username. `{status: "accepted"}` when they had already asked you. */
export function sendFriendRequest(username: string): Promise<SendFriendRequestResponse> {
  return callBackground("jamful:send-friend-request", { username });
}

export function acceptFriendRequest(userId: string): Promise<null> {
  return callBackground("jamful:accept-friend-request", { userId });
}

export function declineFriendRequest(userId: string): Promise<null> {
  return callBackground("jamful:decline-friend-request", { userId });
}

export function cancelFriendRequest(userId: string): Promise<null> {
  return callBackground("jamful:cancel-friend-request", { userId });
}

export function removeFriend(userId: string): Promise<null> {
  return callBackground("jamful:remove-friend", { userId });
}

/** Personal invite link (created if none is live). */
export function getMyInvite(): Promise<InviteResponse> {
  return callBackground("jamful:get-invite", {});
}

/** Invalidate the old invite link and return a new one. */
export function resetInvite(): Promise<InviteResponse> {
  return callBackground("jamful:reset-invite", {});
}

// ---- Feedback ------------------------------------------------------------------------

/**
 * Send private feedback about a game to its developer (`POST /v2/feedback`).
 * `url` is the game's URL (use `like.url`); only origin + path is sent. `text`
 * is trimmed and must be 1 to `FEEDBACK_MAX_LENGTH` (2000) characters; check
 * with `normalizeFeedbackText(text)` from `@jamful/extension-core` before calling.
 * Rejects with `JamfulClientError`: `invalid_request` (bad URL or text),
 * `rate_limited` (server limit, 10 per hour), `consent_required` (Firefox),
 * `network_error`, `timeout`, `unauthorized`, ...
 */
export async function sendFeedback(url: string, text: string): Promise<void> {
  await callBackground("jamful:send-feedback", { url, text });
}

export async function openAvatar() {
  await browser.tabs.create({ url: browser.runtime.getURL("/avatar.html" as never), active: true });
}
