/**
 * UI-facing API of the extension core. Popup and library code should use only
 * this module, `lib/stores.ts` / `lib/hooks.ts`, and the pure helpers from
 * `@jamful/extension-core`. Everything here works from any extension page.
 *
 * All async functions reject with `JamfulClientError` (lib/user-facing-errors.ts),
 * whose `code` is an `ApiErrorCode` or `BackgroundErrorCode` and whose `message`
 * is safe to show. Use `userFriendlyError(err, fallback)` for display.
 */
import { browser, type Browser } from "wxt/browser";
import type {
  CuratedGamesResponse,
  BlocksResponse,
  FriendRequestPolicy,
  Game,
  InviteResponse,
  Me,
  SendFriendRequestResponse,
  UsernameCheckResponse,
} from "@jamful/shared";
import {
  buildLikesExport,
  isLikeableUrl,
  matchLike,
  normalizeGameUrl,
  urlIsUnder,
  normalizeRegistryUrl,
  type LikePatch,
  type LikeRecord,
} from "@jamful/extension-core";
import { IS_E2E_BUILD } from "./build-flags";
import { getConfiguredApiBaseOrNull } from "./runtime-config";
import { findRegistryGame } from "./bundled-games";
import { blobToDataUrl, getCoverBlob } from "./covers";
import type {
  BackgroundMessageType,
  BackgroundParams,
  BackgroundReply,
  BackgroundResult,
  ImportLikesResult,
  LikeTabResult,
  RemovedLike,
  TabSnapshot,
  XAuthResult,
} from "./messages";
import {
  canTrackUrl,
  hasHostPermission,
  requestHostPermissions,
  requestSocialConsent,
  willPromptFor,
} from "./permissions";
import type { EmailFlow, FeedCache, FriendsCache } from "./state";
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

// ---- Current tab (popup) -------------------------------------------------------------

export type CurrentTab =
  | {
      status: "unavailable";
      /**
       * `no-tab`: no active tab. `unsupported`: not a likeable page (chrome://, new tab,
       * extension pages, web stores, file:). `no-access`: Jamful cannot see the URL
       * (page opened without the toolbar button, so no `activeTab` grant).
       */
      reason: "no-tab" | "unsupported" | "no-access";
    }
  | {
      status: "ready";
      /** Pass to `likeCurrentTab`. Holds the full URL in memory only. */
      tab: TabSnapshot;
      /** URL a like would be saved under (registry URL or origin + path). */
      likeUrl: string;
      /** Title a like would get (registry name or page title or hostname). */
      title: string;
      /** Icon to show before liking (registry icon or favicon), or null. */
      iconUrl: string | null;
      registryGame: Game | null;
      /** Play tracking can be enabled for this page in this build (https; localhost in dev/E2E). */
      canTrack: boolean;
      /** Host permission already granted for this origin. */
      hasPermission: boolean;
      /** The browser will show its own permission prompt when this page is added. */
      willPrompt: boolean;
    };

/** E2E builds only: `?e2eTabId=123` on popup.html / library.html targets that tab. */
function e2eTabIdFromLocation(): number | null {
  if (!IS_E2E_BUILD) return null;
  const raw = new URL(globalThis.location.href).searchParams.get("e2eTabId");
  const id = raw == null ? NaN : Number(raw);
  return Number.isInteger(id) && id >= 0 ? id : null;
}

/**
 * Read the page the popup was opened on. Opening the popup from the toolbar
 * button (or the keyboard shortcut) grants `activeTab`, which exposes that
 * tab's URL, title and favicon. Call on popup mount.
 */
export async function getCurrentTab(): Promise<CurrentTab> {
  let tab: Browser.tabs.Tab | undefined;
  try {
    const e2eId = IS_E2E_BUILD ? e2eTabIdFromLocation() : null;
    if (IS_E2E_BUILD && e2eId != null) {
      tab = await browser.tabs.get(e2eId);
    } else {
      [tab] = await browser.tabs.query({ active: true, currentWindow: true });
    }
  } catch {
    tab = undefined;
  }
  if (!tab || tab.id == null || tab.windowId == null) return { status: "unavailable", reason: "no-tab" };
  if (!tab.url) return { status: "unavailable", reason: "no-access" };
  if (!isLikeableUrl(tab.url)) return { status: "unavailable", reason: "unsupported" };

  const registryGame = findRegistryGame(tab.url);
  const likeUrl = (registryGame && normalizeRegistryUrl(registryGame.url)) || normalizeGameUrl(tab.url)!.url;
  const title =
    registryGame?.name || tab.title?.trim() || normalizeGameUrl(tab.url)!.hostname.replace(/^www\./, "");
  return {
    status: "ready",
    tab: {
      tabId: tab.id,
      windowId: tab.windowId,
      url: tab.url,
      title: tab.title ?? null,
      favIconUrl: tab.favIconUrl ?? null,
    },
    likeUrl,
    title,
    iconUrl: registryGame?.icon_url || tab.favIconUrl || null,
    registryGame,
    canTrack: canTrackUrl(tab.url),
    hasPermission: await hasHostPermission(tab.url),
    willPrompt: await willPromptFor(tab.url),
  };
}

/** The like the current page belongs to (same origin, path under the like; longest wins), or null. */
export function likeForTab(tab: CurrentTab, likes: readonly LikeRecord[]): LikeRecord | null {
  return tab.status === "ready" ? matchLike(tab.tab.url, likes) : null;
}

export type LikeCurrentTabResult = LikeTabResult & {
  /** Whether play tracking is on after the permission prompt (false if denied or not possible). */
  trackingEnabled: boolean;
};

/**
 * Like the current page. By default it also asks for play-tracking permission
 * for the page's origin; pass `askPermission: false` to only save the like and
 * ask later with `requestTrackingPermission(like)` (e.g. after telling the user
 * what the browser's prompt is for).
 *
 * When it asks, it MUST be called synchronously from the click handler (it calls
 * `permissions.request` before any await). The like itself is saved by the
 * background, so it is kept even if Chrome closes the popup when the permission
 * dialog opens. If permission is denied the like is saved with
 * `trackingEnabled: false`.
 */
export function likeCurrentTab(
  current: Extract<CurrentTab, { status: "ready" }>,
  opts: { askPermission?: boolean } = {},
): Promise<LikeCurrentTabResult> {
  const likePromise = callBackground("jamful:like-tab", { tab: current.tab });
  const permissionPromise =
    opts.askPermission !== false && current.canTrack && !current.hasPermission
      ? requestHostPermissions([current.tab.url])
      : Promise.resolve(current.hasPermission);
  return Promise.all([likePromise, permissionPromise]).then(async ([result, granted]) => {
    if (granted && !result.like.trackingEnabled) {
      await callBackground("jamful:reconcile-permissions", {}).catch(() => null);
    }
    return { ...result, trackingEnabled: granted };
  });
}

export type AddGameResult = { added: true; like: LikeRecord } | { added: false };

/**
 * Add the current page as a game, all or nothing: the browser is asked for the
 * page's site permission and the game is saved only if that is granted. A page
 * whose site is already allowed (or cannot be tracked at all) is saved directly.
 *
 * MUST be called synchronously from the click handler (it calls
 * `permissions.request` before any await). Chrome may close the popup while its
 * prompt is open; the background then finishes the add when the permission
 * arrives, so this promise may never settle.
 */
export function addCurrentTabAsGame(current: Extract<CurrentTab, { status: "ready" }>): Promise<AddGameResult> {
  const save = () => callBackground("jamful:like-tab", { tab: current.tab }).then((r) => ({ added: true as const, like: r.like }));
  if (!current.canTrack || current.hasPermission) return save();

  const parked = callBackground("jamful:add-when-allowed", { tab: current.tab }).catch(() => null);
  const permission = requestHostPermissions([current.tab.url]);
  return Promise.all([parked, permission]).then(async ([, granted]) => {
    if (!granted) {
      await callBackground("jamful:cancel-pending-add", {}).catch(() => null);
      return { added: false as const };
    }
    // The background may already have added it; liking again returns that same game.
    return save();
  });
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

// ---- Likes ---------------------------------------------------------------------------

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
 * Undo `unlike`. Removing released the game's site permission, so this asks for
 * it back first (the browser returns a permission it granted before without a
 * prompt). MUST be called synchronously from the click handler.
 */
export function restoreLike(removed: RemovedLike): Promise<LikeRecord> {
  const url = removed.record?.url;
  const permission = url && canTrackUrl(url) ? requestHostPermissions([url]) : Promise.resolve(false);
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

/**
 * Create the server account on first use (anonymous, generated username) or
 * return the existing one. Call from the first social action only. On Firefox,
 * call `requestSocialConsent()` synchronously in the same click handler first;
 * without consent this rejects with code `consent_required`.
 */
export function ensureAccount(): Promise<Me> {
  return callBackground("jamful:ensure-account", {});
}

/**
 * `requestSocialConsent()` + `ensureAccount()` for a "Get started" button.
 * Call synchronously from the click handler.
 */
export function startSocial(): Promise<Me> {
  const consent = requestSocialConsent();
  return consent.then((ok) => {
    if (!ok) throw new JamfulClientError("consent_required", "Allow Jamful to share account data to use friends features.");
    return ensureAccount();
  });
}

/** Re-fetch `Me` (updates `accountStore`). Null when there is no account. */
export function refreshMe(): Promise<Me | null> {
  return callBackground("jamful:refresh-me", {});
}

/** Link X to the current account (PKCE in the background; survives the popup closing). */
export function linkX(): Promise<XAuthResult> {
  return callBackground("jamful:x-auth", { mode: "link" });
}

/** Sign in to an existing account with X (recovery). Replaces the current session. */
export function recoverWithX(): Promise<XAuthResult> {
  return callBackground("jamful:x-auth", { mode: "recover" });
}

/** Step 1 of email verification: sends a 6-digit code. The pending state is in `emailFlowStore`. */
export function startEmailVerification(email: string): Promise<EmailFlow> {
  return callBackground("jamful:email-start", { purpose: "verify", email });
}

/** Step 1 of recovery by email: always succeeds; a code is sent only if an account matches. */
export function startEmailRecovery(email: string): Promise<EmailFlow> {
  return callBackground("jamful:email-start", { purpose: "recover", email });
}

/** Step 2 for whichever email flow is pending (verify or recover). */
export function confirmEmailCode(code: string): Promise<{ me: Me; switchedAccount: boolean }> {
  return callBackground("jamful:email-confirm", { code });
}

export function cancelEmailFlow(): Promise<null> {
  return callBackground("jamful:email-cancel", {});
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

/**
 * Forget the session on this browser only (likes stay). Warning for the UI:
 * an account with no verified email or X cannot be recovered afterwards.
 */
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

// ---- Feed and friends ----------------------------------------------------------------

/** Ask the background to refresh the feed (deduped; skipped if <45 s old unless `force`). */
export function refreshFeed(opts: { force?: boolean } = {}): Promise<FeedCache> {
  return callBackground("jamful:refresh-feed", { force: opts.force === true });
}

export function refreshFriends(): Promise<FriendsCache> {
  return callBackground("jamful:refresh-friends", {});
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

export function getBlocks(): Promise<BlocksResponse> {
  return callBackground("jamful:get-blocks", {});
}

export function blockUser(userId: string): Promise<null> {
  return callBackground("jamful:block-user", { userId });
}

export function unblockUser(userId: string): Promise<null> {
  return callBackground("jamful:unblock-user", { userId });
}

/** Personal invite link (created if none is live). */
export function getMyInvite(): Promise<InviteResponse> {
  return callBackground("jamful:get-invite", {});
}

/** Invalidate the old invite link and return a new one. */
export function resetInvite(): Promise<InviteResponse> {
  return callBackground("jamful:reset-invite", {});
}

/**
 * Refresh both the feed and the friends list (in parallel). Call when the popup
 * opens; `useFriendsWithPresence()` does this for you on mount. Never rejects;
 * failures land in `feedStore.error` / `friendsStore.error`. No-op without an account.
 */
export async function refreshSocial(opts: { force?: boolean } = {}): Promise<void> {
  await Promise.allSettled([refreshFeed(opts), refreshFriends()]);
}

// ---- Feedback ------------------------------------------------------------------------

/**
 * Send private feedback about a game to its developer (`POST /v2/feedback`).
 * `url` is the game's URL (use `like.url`); only origin + path is sent. `text`
 * is trimmed and must be 1 to `FEEDBACK_MAX_LENGTH` (2000) characters; check
 * with `normalizeFeedbackText(text)` from `@jamful/extension-core` before calling.
 * Creates the anonymous account first if there is none (`ensureAccount`).
 * On Firefox, call `requestSocialConsent()` synchronously in the click handler first.
 * Rejects with `JamfulClientError`: `invalid_request` (bad URL or text),
 * `rate_limited` (server limit, 10 per hour), `consent_required` (Firefox),
 * `network_error`, `timeout`, `unauthorized`, ...
 */
export async function sendFeedback(url: string, text: string): Promise<void> {
  await callBackground("jamful:send-feedback", { url, text });
}

// ---- Curated games --------------------------------------------------------------------

export type CuratedQuery = { genre?: string | null; players?: "any" | "solo" | "multi"; q?: string; cursor?: string | null };

/**
 * One page of curated games from the server. Sent without the account's session:
 * browsing Curated is not tied to who you are. Rejects when the server cannot be
 * reached; the caller then falls back to the bundled list.
 */
export async function fetchCuratedGames(query: CuratedQuery = {}, signal?: AbortSignal): Promise<CuratedGamesResponse> {
  const base = getConfiguredApiBaseOrNull();
  if (!base) throw new Error("API base not configured");
  const params = new URLSearchParams();
  if (query.genre) params.set("genre", query.genre);
  if (query.players && query.players !== "any") params.set("players", query.players);
  if (query.q?.trim()) params.set("q", query.q.trim());
  if (query.cursor) params.set("cursor", query.cursor);
  const res = await fetch(`${base}/v2/games?${params}`, { credentials: "omit", signal });
  if (!res.ok) throw new Error(`curated games: ${res.status}`);
  return (await res.json()) as CuratedGamesResponse;
}

// ---- Navigation ----------------------------------------------------------------------

/**
 * Launch a saved game: focus an existing tab already on it (same origin, path
 * under `url`, most recently used first) and its window, otherwise open a new
 * tab. Existing tabs can only be found on origins Jamful already has permission
 * for (play tracking on); nothing new is requested. Incognito tabs are never
 * reused. Ignores non-http(s) URLs. Focusing another window closes the popup.
 */
export async function openGame(url: string): Promise<void> {
  const target = normalizeGameUrl(url);
  if (!target) return;
  let tabs: Browser.tabs.Tab[] = [];
  try {
    tabs = await browser.tabs.query({});
  } catch {
    tabs = [];
  }
  const lastAccessed = (t: Browser.tabs.Tab) => (t as { lastAccessed?: number }).lastAccessed ?? 0;
  const existing = tabs
    .filter((t) => t.id != null && !t.incognito && !!t.url && urlIsUnder(t.url, target.url))
    .sort((a, b) => Number(b.active) - Number(a.active) || lastAccessed(b) - lastAccessed(a))[0];
  if (existing?.id != null) {
    try {
      await browser.tabs.update(existing.id, { active: true });
      await browser.windows.update(existing.windowId, { focused: true }).catch(() => undefined);
      return;
    } catch {
      /* tab went away; open a new one */
    }
  }
  await browser.tabs.create({ url, active: true });
}

/** Open a URL in a new tab (e.g. a feed entry's Play button: `playUrlForEntry(entry)`). */
export async function openUrl(url: string): Promise<void> {
  if (!/^https?:\/\//i.test(url)) return;
  await browser.tabs.create({ url, active: true });
}

/** Open Jamful's home page (`library.html`) in a new tab, optionally on its Curated tab. */
export async function openLibrary(tab: "liked" | "curated" = "liked"): Promise<void> {
  const url = browser.runtime.getURL("/library.html" as never) + (tab === "curated" ? "#curated" : "");
  await browser.tabs.create({ url, active: true });
}
