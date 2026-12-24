/** Message routing for extension pages and for the website (background only). */
import { browser, type Browser } from "wxt/browser";
import { JamfulApiError } from "@jamful/extension-api";
import type { ExternalAcceptInviteResponse, ExternalMessage, ExternalPingResponse } from "@jamful/shared";
import { isLikeableUrl, normalizeFeedbackText, normalizeGameUrl, presenceUrl } from "@jamful/extension-core";
import { EXTERNAL_ORIGINS } from "../build-flags";
import { hasDataConsent } from "../permissions";
import {
  isBackgroundMessage,
  type BackgroundMessage,
  type BackgroundMessageType,
  type BackgroundReply,
  type BackgroundResult,
  type Here,
} from "../messages";
import { STORAGE_KEYS } from "../storage-keys";
import { errorCodeOf, messageForErrorCode, sanitizeServerMessage } from "../user-facing-errors";
import {
  cancelSignIn,
  checkUsername,
  claimUsername,
  confirmSignIn,
  deleteAccount,
  keepInvite,
  refreshMe,
  setFriendPolicy,
  signOut,
  startSignIn,
} from "./account";
import { apiClient } from "./api";
import { goNext, openGame } from "./go";
import { importLikes, likeTab, readLikes, reconcilePermissions, restoreLike, unlike, updateLike } from "./likes";
import { LOOKING_FRESH_MS, refreshSocial } from "./social";
import { BgError, getMuted, getToken, isInvisible, setStored } from "./storage";
import { gameInTab } from "./tabs";
import { setUsageSharing } from "./usage";
import { evaluate, getVisit } from "./visit";

type Handlers = {
  [K in BackgroundMessageType]: (
    msg: Extract<BackgroundMessage, { type: K }>,
  ) => Promise<BackgroundResult<K>>;
};

function requireString(v: unknown, max = 200): string {
  if (typeof v !== "string" || !v || v.length > max) throw new BgError("invalid_request");
  return v;
}

/** After a friendship change. */
async function afterFriendsChange(): Promise<void> {
  await refreshSocial(0);
}

/** The id used in a room while there is no visit to share one with, such as when hidden. */
let looking: { url: string; sid: string } | null = null;

function lookingSid(url: string): string {
  if (looking?.url !== url) looking = { url, sid: crypto.randomUUID() };
  return looking.sid;
}

async function here(tabId: number): Promise<Here> {
  const tab = await browser.tabs.get(tabId).catch(() => undefined);
  const game = await gameInTab(tab, await readLikes());
  const url = tab?.url;
  const page = game ?? (url && isLikeableUrl(url) ? { url: normalizeGameUrl(url)!.url, title: tab?.title ?? "" } : null);
  let room: Here["room"] = null;
  if (game && (await hasDataConsent("browsingActivity"))) {
    // The popup and the background are one visit, so a person is counted once.
    await evaluate();
    const visit = await getVisit();
    const same = visit?.url === game.url;
    room = { url: game.url, sid: same ? visit.sid : lookingSid(game.url), hidden: await isInvisible() };
  }
  return {
    tabId,
    game: game && { url: game.url, title: game.title },
    page: page && { url: page.url, title: page.title },
    likeId: game?.like?.id ?? null,
    room,
  };
}

function requireTabId(v: unknown): number {
  if (typeof v !== "number" || !Number.isInteger(v)) throw new BgError("invalid_request");
  return v;
}

const handlers: Handlers = {
  "jamful:here": async (m) => here(requireTabId(m.tabId)),
  "jamful:next": async (m) => goNext(m.tabId == null ? null : requireTabId(m.tabId), m.fromPopup === true),
  "jamful:open": async (m) => openGame(requireString(m.url, 2048), m.fromPopup === true),

  "jamful:like": async (m) => {
    const like = await likeTab(requireTabId(m.tabId));
    void evaluate();
    return like;
  },
  "jamful:unlike": async (m) => {
    const removed = await unlike(requireString(m.id));
    void evaluate();
    return removed;
  },
  "jamful:restore-like": async (m) => {
    const record = await restoreLike(m.removed);
    void evaluate();
    return record;
  },
  "jamful:update-like": async (m) => {
    const record = await updateLike(requireString(m.id), m.patch);
    void evaluate();
    return record;
  },
  "jamful:import-likes": async (m) => importLikes(requireString(m.json, 64 * 1024 * 1024)),
  "jamful:reconcile-permissions": async () => {
    await reconcilePermissions();
    await evaluate();
    return null;
  },

  "jamful:refresh-me": async () => refreshMe(),
  "jamful:sign-in": async (m) => startSignIn(m.email),
  "jamful:sign-in-code": async (m) => confirmSignIn(m.code),
  "jamful:sign-in-cancel": async () => {
    await cancelSignIn();
    return null;
  },
  "jamful:sign-out": async () => {
    await signOut();
    return null;
  },
  "jamful:delete-account": async () => {
    await deleteAccount();
    return null;
  },
  "jamful:set-friend-policy": async (m) => setFriendPolicy(m.policy),
  "jamful:check-username": async (m) => checkUsername(m.name),
  "jamful:claim-username": async (m) => claimUsername(m.username),

  "jamful:set-invisible": async (m) => {
    await setStored({ [STORAGE_KEYS.presenceInvisible]: m.invisible === true });
    await evaluate();
    return null;
  },
  "jamful:set-usage-sharing": async (m) => {
    if (typeof m.enabled !== "boolean") throw new BgError("invalid_request");
    await setUsageSharing(m.enabled);
    return null;
  },

  "jamful:mute": async (m) => {
    const person = { id: requireString(m.person?.id), username: requireString(m.person?.username) };
    const others = (await getMuted()).filter((p) => p.id !== person.id);
    await setStored({ [STORAGE_KEYS.muted]: [...others, person] });
    return null;
  },
  "jamful:unmute": async (m) => {
    await setStored({ [STORAGE_KEYS.muted]: (await getMuted()).filter((p) => p.id !== m.id) });
    return null;
  },
  "jamful:report": async (m) => {
    const text = typeof m.text === "string" ? m.text.slice(0, 1000) : undefined;
    await apiClient().report({ user_id: requireString(m.userId), url: requireString(m.url, 2048), text });
    return null;
  },
  "jamful:refresh-social": async ({ looking }) => {
    await refreshSocial(looking ? LOOKING_FRESH_MS : undefined);
    return null;
  },
  "jamful:send-friend-request": async (m) => {
    const res = await apiClient().sendFriendRequest(requireString(m.username, 64));
    await afterFriendsChange();
    return res;
  },
  "jamful:accept-friend-request": async (m) => {
    await apiClient().acceptFriendRequest(requireString(m.userId));
    await afterFriendsChange();
    return null;
  },
  "jamful:decline-friend-request": async (m) => {
    await apiClient().declineFriendRequest(requireString(m.userId));
    await afterFriendsChange();
    return null;
  },
  "jamful:cancel-friend-request": async (m) => {
    await apiClient().cancelFriendRequest(requireString(m.userId));
    await afterFriendsChange();
    return null;
  },
  "jamful:remove-friend": async (m) => {
    await apiClient().removeFriend(requireString(m.userId));
    await afterFriendsChange();
    return null;
  },
  "jamful:send-feedback": async (m) => {
    const url = presenceUrl(typeof m.url === "string" ? m.url : null);
    const text = normalizeFeedbackText(typeof m.text === "string" ? m.text : "");
    if (!url || !text) throw new BgError("invalid_request");
    // Firefox: the game URL and the message are sent; both need consent (no-op on Chrome).
    if (!(await hasDataConsent("browsingActivity")) || !(await hasDataConsent("personalCommunications"))) {
      throw new BgError("consent_required");
    }
    await apiClient().sendFeedback({ url, text });
    return null;
  },
  "jamful:get-invite": async () => apiClient().getMyInvite(),
  "jamful:reset-invite": async () => apiClient().resetInvite(),
};

function errorReply(error: unknown): BackgroundReply<never> {
  const code = error instanceof BgError ? error.code : errorCodeOf(error);
  const status = error instanceof JamfulApiError ? error.status : undefined;
  const fallback = "Something went wrong. Try again.";
  const raw = error instanceof BgError && error.message !== error.code ? error.message : null;
  const message =
    messageForErrorCode(code) ??
    sanitizeServerMessage(raw ?? (error instanceof JamfulApiError ? error.message : null), fallback) ??
    fallback;
  return { ok: false, code, message, ...(status ? { status } : {}) };
}

async function dispatch(msg: BackgroundMessage): Promise<BackgroundReply> {
  const handler = handlers[msg.type] as ((m: BackgroundMessage) => Promise<unknown>) | undefined;
  if (!handler) return { ok: false, code: "invalid_request", message: "Unknown request." };
  try {
    return { ok: true, data: await handler(msg) };
  } catch (error) {
    return errorReply(error);
  }
}

/** `runtime.onMessage` listener for extension pages. */
export function onInternalMessage(
  message: unknown,
  sender: Browser.runtime.MessageSender,
  sendResponse: (reply: BackgroundReply) => void,
): boolean | undefined {
  if (sender.id !== browser.runtime.id || !isBackgroundMessage(message)) return undefined;
  void dispatch(message).then(sendResponse);
  return true;
}

// ---- Website messages (externally_connectable) ----------------------------------

const INVITE_CODE_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;

function isAllowedExternalSender(sender: Browser.runtime.MessageSender): boolean {
  const origin = sender.origin ?? (sender.url ? new URL(sender.url).origin : null);
  return !!origin && EXTERNAL_ORIGINS.includes(origin);
}

async function acceptInviteFromWebsite(code: string): Promise<ExternalAcceptInviteResponse> {
  try {
    if (!(await getToken())) {
      await keepInvite(code);
      return { ok: false, error: "no_account" };
    }
    const res = await apiClient().acceptInvite(code);
    void afterFriendsChange();
    return { ok: true, friend: res.friend };
  } catch (error) {
    // Error codes only (no spaces): the website maps them to copy.
    const code = error instanceof BgError ? error.code : errorCodeOf(error);
    return { ok: false, error: code };
  }
}

/** `runtime.onMessageExternal` listener: `jamful:ping` and `jamful:accept-invite` from the website. */
export function onExternalMessage(
  message: unknown,
  sender: Browser.runtime.MessageSender,
  sendResponse: (reply: ExternalPingResponse | ExternalAcceptInviteResponse) => void,
): boolean | undefined {
  if (!isAllowedExternalSender(sender)) return undefined;
  const msg = message as ExternalMessage | null;
  if (!msg || typeof msg !== "object") return undefined;
  if (msg.type === "jamful:ping") {
    sendResponse({ ok: true, version: browser.runtime.getManifest().version });
    return undefined;
  }
  if (msg.type === "jamful:accept-invite") {
    if (typeof msg.code !== "string" || !INVITE_CODE_PATTERN.test(msg.code)) {
      sendResponse({ ok: false, error: "invite_not_found" });
      return undefined;
    }
    void acceptInviteFromWebsite(msg.code).then(sendResponse);
    return true;
  }
  return undefined;
}
