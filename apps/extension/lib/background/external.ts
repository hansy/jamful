/** Messages from the website (`externally_connectable`): friend links, sign-ins, and the buttons on profiles. */
import { browser, type Browser } from "wxt/browser";
import { isLikeableUrl, validateLookupUsername } from "@jamful/extension-core";
import type {
  ExternalAddFriendResponse,
  ExternalMessage,
  ExternalOkResponse,
  ExternalPingResponse,
  ExternalRelationResponse,
} from "@jamful/shared";
import { SITE_ORIGIN } from "../build-flags";
import { openExtensionPage } from "../pages";
import type { PopupStart } from "../state";
import { SESSION_KEYS } from "../storage-keys";
import { errorCodeOf, userFriendlyError } from "../user-facing-errors";
import { keepFriendCode } from "./account";
import { apiClient } from "./api";
import { openGame } from "./go";
import { claimOAuth, isWaitingFor } from "./oauth";
import { LOOKING_FRESH_MS, personNamed, refreshSocial, relationTo } from "./social";
import { BgError, getToken } from "./storage";

type Reply = ExternalPingResponse | ExternalAddFriendResponse | ExternalRelationResponse | ExternalOkResponse;

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{1,128}$/;
const OK: ExternalOkResponse = { ok: true };
const SIGN_IN_FAILED = "That sign-in didn't work. Try again.";

function token(value: unknown, error: string): string {
  if (typeof value !== "string" || !TOKEN_PATTERN.test(value)) throw new BgError(error);
  return value;
}

function text(value: unknown, max: number): string {
  if (typeof value !== "string" || !value || value.length > max) throw new BgError("invalid_request");
  return value;
}

function username(value: unknown): string {
  const name = validateLookupUsername(text(value, 64));
  if (!name.ok) throw new BgError("user_not_found");
  return name.username;
}

async function requireAccount(): Promise<void> {
  if (!(await getToken())) throw new BgError("no_account");
}

/** Do something about a person, then say how things are with them now. */
async function change(name: string, action: () => Promise<unknown>): Promise<ExternalRelationResponse> {
  await requireAccount();
  await action();
  await refreshSocial(0);
  return { ok: true, relation: await relationTo(name) };
}

async function addFriend(code: string): Promise<ExternalAddFriendResponse> {
  if (!(await getToken())) {
    await keepFriendCode(code);
    throw new BgError("no_account");
  }
  const { friend } = await apiClient().addFriend(code);
  void refreshSocial(0);
  return { ok: true, friend };
}

/** The page only says that it failed. The popup says why, when it is opened next. */
async function finishSignIn(flow: string, code: string): Promise<void> {
  const ours = await isWaitingFor(flow);
  await claimOAuth(flow, code).catch(async (error: unknown) => {
    if (ours) {
      const start: PopupStart = { signInError: userFriendlyError(error, SIGN_IN_FAILED) };
      await browser.storage.session.set({ [SESSION_KEYS.popupStart]: start });
    }
    throw error;
  });
}

async function askToSignUp(): Promise<void> {
  const start: PopupStart = "sign-up";
  await browser.storage.session.set({ [SESSION_KEYS.popupStart]: start });
  try {
    await browser.action.openPopup();
  } catch {
    await openExtensionPage("popup.html");
  }
}

async function answer(msg: ExternalMessage): Promise<Reply | undefined> {
  switch (msg.type) {
    case "jamful:ping":
      return { ok: true, version: browser.runtime.getManifest().version };
    case "jamful:add-friend":
      return addFriend(token(msg.code, "friend_code_not_found"));
    case "jamful:signed-in":
      await finishSignIn(token(msg.flow, "sign_in_failed"), token(msg.code, "sign_in_failed"));
      return OK;
    case "jamful:relation": {
      const name = username(msg.username);
      await refreshSocial(LOOKING_FRESH_MS);
      return { ok: true, relation: await relationTo(name) };
    }
    case "jamful:follow": {
      const name = username(msg.username);
      if (typeof msg.follow !== "boolean") throw new BgError("invalid_request");
      return change(name, async () =>
        msg.follow ? apiClient().follow(name) : apiClient().unfollow((await personNamed(name)).id),
      );
    }
    case "jamful:play": {
      const url = text(msg.url, 2048);
      if (!isLikeableUrl(url)) throw new BgError("invalid_request");
      await openGame(url, typeof msg.title === "string" ? msg.title.slice(0, 200) : undefined, false);
      return OK;
    }
    case "jamful:open-games":
      await openExtensionPage("library.html");
      return OK;
    case "jamful:sign-up":
      await askToSignUp();
      return OK;
    default:
      return undefined;
  }
}

function fromWebsite(sender: Browser.runtime.MessageSender): boolean {
  const origin = sender.origin ?? (sender.url ? new URL(sender.url).origin : null);
  return origin === SITE_ORIGIN;
}

/** `runtime.onMessageExternal` listener. Errors go back as codes, which the website maps to its own words. */
export function onExternalMessage(
  message: unknown,
  sender: Browser.runtime.MessageSender,
  sendResponse: (reply?: Reply) => void,
): boolean | undefined {
  if (!fromWebsite(sender) || !message || typeof message !== "object") return undefined;
  answer(message as ExternalMessage).then(sendResponse, (error: unknown) =>
    sendResponse({ ok: false, error: error instanceof BgError ? error.code : errorCodeOf(error) }),
  );
  return true;
}
