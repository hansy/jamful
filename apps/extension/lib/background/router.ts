/** Messages from the extension's own pages (background only). */
import { browser, type Browser } from "wxt/browser";
import { JamfulApiError } from "@jamful/extension-api";
import { cleanCover, cleanGenres, cleanIconUrl, isLikeableUrl, normalizeGameUrl } from "@jamful/extension-core";
import { SITE_ORIGIN } from "../build-flags";
import {
  isBackgroundMessage,
  type BackgroundMessage,
  type BackgroundMessageType,
  type BackgroundReply,
  type BackgroundResult,
  type Here,
} from "../messages";
import { errorCodeOf, messageForErrorCode, sanitizeServerMessage } from "../user-facing-errors";
import {
  cancelSignIn,
  checkUsername,
  claimUsername,
  confirmSignIn,
  deleteAccount,
  disconnectBluesky,
  ensureAccount,
  ME_LOOKING_STALE_MS,
  refreshMe,
  refreshMeIfStale,
  setHidden,
  signOut,
  startSignIn,
} from "./account";
import { apiClient } from "./api";
import { setAvatar } from "./avatar";
import { goRandom, openGame } from "./go";
import { likeGame, likeTab, readLikes, restoreLike, unlike, updateLike } from "./likes";
import { claimOAuthFromTab, startOAuth } from "./oauth";
import { curate, flushSaved, GAMES_PAGE_FRESH_MS, getDiscover, refreshSaved } from "./saved";
import type { PeopleList } from "../state";
import { changing, findPerson, getFriendCode, loadMorePeople, pageOf, refreshSocial, removing } from "./social";
import { declineSquad, inviteToSquad, joinSquad, leaveSquad, setReady, syncSquad } from "./squad";
import { BgError } from "./storage";
import { gameInTab, noteTabSeen } from "./tabs";
import { setUsageSharing } from "./usage";
import { evaluate, scheduleEvaluate } from "./visit";

type Handlers = {
  [K in BackgroundMessageType]: (
    msg: Extract<BackgroundMessage, { type: K }>,
  ) => Promise<BackgroundResult<K>>;
};

function requireString(v: unknown, max = 200): string {
  if (typeof v !== "string" || !v || v.length > max) throw new BgError("invalid_request");
  return v;
}

function requireTabId(v: unknown): number {
  if (typeof v !== "number" || !Number.isInteger(v)) throw new BgError("invalid_request");
  return v;
}

function requireBoolean(v: unknown): boolean {
  if (typeof v !== "boolean") throw new BgError("invalid_request");
  return v;
}

function requirePeopleList(v: unknown): PeopleList {
  if (v !== "friends" && v !== "following") throw new BgError("invalid_request");
  return v;
}

const tabIdOrNull = (v: unknown) => (v == null ? null : requireTabId(v));

async function done(work: Promise<unknown>): Promise<null> {
  await work;
  return null;
}

/** After saving, removing or curating: it may be the game being played, and the account wants to know. */
async function savedChanged<T>(change: Promise<T>): Promise<T> {
  const result = await change;
  void evaluate();
  void flushSaved().catch(() => undefined);
  return result;
}

async function here(tabId: number): Promise<Here> {
  const tab = await browser.tabs.get(tabId).catch(() => undefined);
  if (tab) await noteTabSeen(tab);
  scheduleEvaluate();
  const game = await gameInTab(tab, await readLikes());
  const iconUrl = game?.like?.iconUrl ?? cleanIconUrl(tab?.favIconUrl);
  const url = tab?.url;
  const page = game ?? (url && isLikeableUrl(url) && new URL(url).origin !== SITE_ORIGIN ? { url: normalizeGameUrl(url)!.url, title: tab?.title ?? "" } : null);
  return {
    tabId,
    page: page && { url: page.url, title: page.title, iconUrl, cover: game?.facts?.cover ?? null },
    isGame: game != null,
    likeId: game?.like?.id ?? null,
  };
}

async function withAccount<T>(work: () => Promise<T>): Promise<T> {
  await ensureAccount();
  return work();
}

const handlers: Handlers = {
  "jamful:here": async (m) => here(requireTabId(m.tabId)),
  "jamful:random": async (m) => goRandom(tabIdOrNull(m.tabId), m.fromPopup === true),
  "jamful:open": async (m) =>
    done(openGame(requireString(m.url, 2048), m.title === undefined ? undefined : String(m.title), m.fromPopup === true)),

  "jamful:like": async (m) => savedChanged(likeTab(requireTabId(m.tabId))),
  "jamful:like-game": async (m) => savedChanged(likeGame(requireString(m.url, 2048), String(m.title ?? ""), { genres: cleanGenres(m.genres), cover: cleanCover(m.cover) })),
  "jamful:unlike": async (m) => savedChanged(unlike(requireString(m.id))),
  "jamful:restore-like": async (m) => savedChanged(restoreLike(m.removed)),
  "jamful:update-like": async (m) => savedChanged(updateLike(requireString(m.id), m.patch)),
  "jamful:curate": async (m) =>
    savedChanged(
      withAccount(() => curate(requireString(m.id), requireBoolean(m.curated), typeof m.since === "number" ? m.since : undefined)),
    ),
  "jamful:refresh-saved": async () => done(refreshSaved(GAMES_PAGE_FRESH_MS)),
  "jamful:get-discover": async () => getDiscover(),

  "jamful:refresh-me": async () => refreshMe(),
  "jamful:sign-in": async (m) => startSignIn(m.email),
  "jamful:sign-in-code": async (m) => confirmSignIn(m.code),
  "jamful:sign-in-cancel": async () => done(cancelSignIn()),
  "jamful:oauth-start": async (m) =>
    done(startOAuth(m.provider, m.handle === undefined ? undefined : requireString(m.handle, 300))),
  "jamful:oauth-claim": async (m) => claimOAuthFromTab(requireTabId(m.tabId)),
  "jamful:disconnect-bluesky": async () => disconnectBluesky(),
  "jamful:sign-out": async () => done(signOut()),
  "jamful:delete-account": async () => done(deleteAccount()),
  "jamful:check-username": async (m) => checkUsername(m.name),
  "jamful:claim-username": async (m) => claimUsername(m.username),
  "jamful:set-avatar": async (m) => done(setAvatar(requireString(m.avatar, 100_000))),

  "jamful:set-hidden": async (m) => setHidden(requireBoolean(m.hidden)),
  "jamful:set-usage-sharing": async (m) => done(setUsageSharing(requireBoolean(m.enabled))),

  "jamful:refresh-social": async () => {
    void refreshSaved().catch(() => undefined);
    void refreshMeIfStale(ME_LOOKING_STALE_MS);
    return done(refreshSocial());
  },
  "jamful:more-people": async ({ list }) => {
    return done(loadMorePeople(requirePeopleList(list)));
  },
  "jamful:search-people": async (m) =>
    pageOf(requirePeopleList(m.list), m.after === undefined ? undefined : requireString(m.after, 64), requireString(m.words, 64)),
  "jamful:find-person": async (m) => findPerson(requireString(m.username, 64)),
  "jamful:follow": async (m) => changing(withAccount(() => apiClient().follow(requireString(m.username, 64)))),
  "jamful:unfollow": async (m) => done(removing("following", m.userId, apiClient().unfollow(requireString(m.userId)))),
  "jamful:add-friend": async (m) => changing(withAccount(() => apiClient().addFriend(requireString(m.code, 256)))),
  "jamful:remove-friend": async (m) => done(removing("friends", m.userId, apiClient().removeFriend(requireString(m.userId)))),
  "jamful:get-friend-code": async () => withAccount(getFriendCode),

  "jamful:squad-sync": async (m) => syncSquad(m.fromPopup === true),
  "jamful:squad-invite": async (m) => inviteToSquad(requireString(m.userId), tabIdOrNull(m.tabId)),
  "jamful:squad-join": async (m) =>
    joinSquad(requireString(m.squadId), { tabId: tabIdOrNull(m.tabId), fromPopup: m.fromPopup === true }),
  "jamful:squad-decline": async (m) => declineSquad(requireString(m.squadId)),
  "jamful:squad-leave": async () => leaveSquad(),
  "jamful:squad-ready": async (m) =>
    setReady(requireBoolean(m.ready), { tabId: tabIdOrNull(m.tabId), fromPopup: m.fromPopup === true }),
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
