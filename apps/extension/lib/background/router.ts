/** Message routing for extension pages and for the website (background only). */
import { browser, type Browser } from "wxt/browser";
import { JamfulApiError } from "@jamful/extension-api";
import type { ExternalAcceptInviteResponse, ExternalMessage, ExternalPingResponse } from "@jamful/shared";
import { normalizeFeedbackText, presenceUrl } from "@jamful/extension-core";
import { EXTERNAL_ORIGINS } from "../build-flags";
import { hasDataConsent } from "../permissions";
import {
  isBackgroundMessage,
  type BackgroundMessage,
  type BackgroundMessageType,
  type BackgroundReply,
  type BackgroundResult,
  type TabSnapshot,
} from "../messages";
import { STORAGE_KEYS } from "../storage-keys";
import { errorCodeOf, messageForErrorCode, sanitizeServerMessage } from "../user-facing-errors";
import {
  cancelEmailFlow,
  checkUsername,
  claimUsername,
  confirmEmailFlow,
  deleteAccount,
  ensureAccount,
  refreshMe,
  runXAuth,
  setFriendPolicy,
  signOut,
  startEmailFlow,
} from "./account";
import { apiClient } from "./api";
import { refreshFeed, refreshFriends } from "./feed";
import { importLikes, likeTab, reconcilePermissions, restoreLike, unlike, updateLike } from "./likes";
import { clearPendingAdd, setPendingAdd } from "./pending-add";
import { BgError, setStored } from "./storage";
import { evaluate } from "./tracker";
import { setUsageSharing } from "./usage";

type Handlers = {
  [K in BackgroundMessageType]: (
    msg: Extract<BackgroundMessage, { type: K }>,
  ) => Promise<BackgroundResult<K>>;
};

function requireString(v: unknown, max = 200): string {
  if (typeof v !== "string" || !v || v.length > max) throw new BgError("invalid_request");
  return v;
}

/** After a friendship change: refresh friends and the feed. */
async function afterFriendsChange(): Promise<void> {
  await refreshFriends();
  void refreshFeed(true);
}

function requireTab(t: TabSnapshot | undefined): TabSnapshot {
  if (!t || typeof t.tabId !== "number" || typeof t.windowId !== "number" || typeof t.url !== "string") {
    throw new BgError("tab_unavailable");
  }
  return t;
}

const handlers: Handlers = {
  "jamful:add-when-allowed": async (m) => {
    await setPendingAdd(requireTab(m.tab));
    return null;
  },
  "jamful:cancel-pending-add": async () => {
    await clearPendingAdd();
    return null;
  },
  "jamful:like-tab": async (m) => {
    const t = requireTab(m.tab);
    const result = await likeTab(t);
    void evaluate();
    return result;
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
    void evaluate({ forceHeartbeat: m.patch?.sharePresence === true });
    return record;
  },
  "jamful:import-likes": async (m) => importLikes(requireString(m.json, 64 * 1024 * 1024)),
  "jamful:reconcile-permissions": async () => {
    await reconcilePermissions();
    await evaluate();
    return null;
  },

  "jamful:ensure-account": async () => ensureAccount(),
  "jamful:refresh-me": async () => refreshMe(),
  "jamful:x-auth": async (m) => {
    if (m.mode !== "link" && m.mode !== "recover") throw new BgError("invalid_request");
    return runXAuth(m.mode);
  },
  "jamful:email-start": async (m) => startEmailFlow(m.purpose, m.email),
  "jamful:email-confirm": async (m) => confirmEmailFlow(m.code),
  "jamful:email-cancel": async () => {
    await cancelEmailFlow();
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

  "jamful:refresh-feed": async (m) => refreshFeed(m.force === true),
  "jamful:refresh-friends": async () => refreshFriends(),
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
  "jamful:get-blocks": async () => apiClient().getBlocks(),
  "jamful:block-user": async (m) => {
    await apiClient().blockUser(requireString(m.userId));
    await afterFriendsChange();
    return null;
  },
  "jamful:unblock-user": async (m) => {
    await apiClient().unblockUser(requireString(m.userId));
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
    await ensureAccount(); // feedback is a user action and may create the anonymous account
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
    await ensureAccount();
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
