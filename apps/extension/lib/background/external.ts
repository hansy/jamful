/** Messages from the website (`externally_connectable`): sign-ins, and the buttons on profiles. */
import { browser, type Browser } from "wxt/browser";
import { isLikeableUrl, validateUsername } from "@jamful/extension-core";
import type {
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
import { withAccount } from "./account";
import { apiClient } from "./api";
import { openGame } from "./go";
import { claimOAuth, isWaitingFor } from "./oauth";
import { personNamed, refreshSocial, relationTo } from "./social";
import { record } from "./stats";
import { BgError } from "./storage";

type Reply = ExternalPingResponse | ExternalRelationResponse | ExternalOkResponse;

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
  const name = validateUsername(text(value, 64));
  if (!name.ok) throw new BgError("user_not_found");
  return name.username;
}

/** Do something about a person, then say how things are with them now. */
async function change(name: string, action: () => Promise<unknown>): Promise<ExternalRelationResponse> {
  await withAccount(action);
  void refreshSocial(0);
  return { ok: true, relation: await relationTo(name) };
}

/** The page only says whether it worked. The popup says the rest, when it is opened next. */
async function finishSignIn(flow: string, code: string): Promise<void> {
  const ours = await isWaitingFor(flow);
  const tellPopup = (start: PopupStart) => browser.storage.session.set({ [SESSION_KEYS.popupStart]: start });
  const signedIn = await claimOAuth(flow, code).catch(async (error: unknown) => {
    if (ours) await tellPopup({ signInError: userFriendlyError(error, SIGN_IN_FAILED) });
    throw error;
  });
  if (signedIn?.created) await tellPopup({ created: true });
}

async function answer(msg: ExternalMessage): Promise<Reply | undefined> {
  switch (msg.type) {
    case "jamful:ping":
      return { ok: true, version: browser.runtime.getManifest().version };
    case "jamful:signed-in":
      await finishSignIn(token(msg.flow, "sign_in_failed"), token(msg.code, "sign_in_failed"));
      return OK;
    case "jamful:relation":
      return { ok: true, relation: await relationTo(username(msg.username)) };
    case "jamful:follow": {
      const name = username(msg.username);
      if (typeof msg.follow !== "boolean") throw new BgError("invalid_request");
      const answer = await change(name, async () =>
        msg.follow ? apiClient().follow(name) : apiClient().unfollow((await personNamed(name)).id),
      );
      record(msg.follow ? "person_followed" : "person_unfollowed");
      return answer;
    }
    case "jamful:play": {
      const url = text(msg.url, 2048);
      if (!isLikeableUrl(url)) throw new BgError("invalid_request");
      await openGame(url, typeof msg.title === "string" ? msg.title.slice(0, 200) : undefined, false, "profile");
      record("game_opened", { source: "profile" }, url);
      return OK;
    }
    case "jamful:open-games":
      await openExtensionPage("library.html");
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
