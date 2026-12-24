/**
 * Typed messages between extension pages (popup, library) and the background.
 *
 * Every message is `{ type, ...params }` and every reply is a `BackgroundReply`.
 * UI code should call the wrappers in `lib/client.ts` instead of sending these directly.
 */
import type {
  FriendRequestPolicy,
  InviteResponse,
  Me,
  SendFriendRequestResponse,
  UsernameCheckResponse,
} from "@jamful/shared";
import type { LikePatch, LikeRecord } from "@jamful/extension-core";
import type { EmailFlow, MutedPerson } from "./state";

/** What the tab beside the popup or panel is on. */
export type Here = {
  tabId: number;
  /**
   * The game, when it is one: in the registry, liked, or opened by Jamful.
   * Only games have people and chat.
   */
  game: { url: string; title: string } | null;
  /** Something that can be liked: the game, or any other web page Jamful can see. */
  page: { url: string; title: string } | null;
  likeId: string | null;
  /** How to join the game's room (lib/room.ts). `hidden`: read it without appearing in it. */
  room: { url: string; sid: string; hidden: boolean } | null;
};

/** What `unlike` removed, so the UI can offer undo with `restoreLike`. */
export type RemovedLike = {
  record: LikeRecord;
  /** Cover as a data URL, or null. */
  cover: string | null;
};

export type ImportLikesResult = {
  added: number;
  merged: number;
  invalid: number;
  /** Host permission patterns of added likes that are not yet granted (see `requestTrackingPermission`). */
  originsNeedingPermission: string[];
};

/** Message type → [params, result]. */
export type BackgroundApi = {
  // Where you are, and going elsewhere
  "jamful:here": [{ tabId: number }, Here];
  "jamful:next": [{ tabId: number | null; fromPopup: boolean }, { url: string }];
  "jamful:open": [{ url: string; fromPopup: boolean }, null];

  // Likes (the background is the only writer)
  "jamful:like": [{ tabId: number }, LikeRecord];
  "jamful:unlike": [{ id: string }, RemovedLike | null];
  "jamful:restore-like": [{ removed: RemovedLike }, LikeRecord];
  "jamful:update-like": [{ id: string; patch: LikePatch }, LikeRecord];
  "jamful:import-likes": [{ json: string }, ImportLikesResult];
  "jamful:reconcile-permissions": [Record<string, never>, null];

  // Account
  "jamful:refresh-me": [Record<string, never>, Me | null];
  /** Signing up and signing in are the same: an emailed code. */
  "jamful:sign-in": [{ email: string }, EmailFlow];
  "jamful:sign-in-code": [{ code: string }, Me];
  "jamful:sign-in-cancel": [Record<string, never>, null];
  "jamful:sign-out": [Record<string, never>, null];
  "jamful:delete-account": [Record<string, never>, null];
  "jamful:set-friend-policy": [{ policy: FriendRequestPolicy }, Me];
  "jamful:check-username": [{ name: string }, UsernameCheckResponse];
  "jamful:claim-username": [{ username: string }, Me];

  // Settings
  "jamful:set-invisible": [{ invisible: boolean }, null];
  /** Anonymous daily usage reports on or off. Off deletes what was recorded and not yet sent. */
  "jamful:set-usage-sharing": [{ enabled: boolean }, null];

  // People
  "jamful:mute": [{ person: MutedPerson }, null];
  "jamful:unmute": [{ id: string }, null];
  "jamful:report": [{ userId: string; url: string; text?: string }, null];
  /** Friends, requests and who is playing, into `friendsStore` and `feedStore`. */
  "jamful:refresh-social": [{ looking: boolean }, null];
  "jamful:send-friend-request": [{ username: string }, SendFriendRequestResponse];
  "jamful:accept-friend-request": [{ userId: string }, null];
  "jamful:decline-friend-request": [{ userId: string }, null];
  "jamful:cancel-friend-request": [{ userId: string }, null];
  "jamful:remove-friend": [{ userId: string }, null];
  "jamful:send-feedback": [{ url: string; text: string }, null];
  "jamful:get-invite": [Record<string, never>, InviteResponse];
  "jamful:reset-invite": [Record<string, never>, InviteResponse];
};

export type BackgroundMessageType = keyof BackgroundApi;
export type BackgroundParams<K extends BackgroundMessageType> = BackgroundApi[K][0];
export type BackgroundResult<K extends BackgroundMessageType> = BackgroundApi[K][1];
export type BackgroundMessage = {
  [K in BackgroundMessageType]: { type: K } & BackgroundParams<K>;
}[BackgroundMessageType];

export type BackgroundReply<T = unknown> =
  | { ok: true; data: T }
  | {
      ok: false;
      /** `ApiErrorCode`, or one of `BackgroundErrorCode`. */
      code: string;
      /** Safe, user-facing message. */
      message: string;
      /** HTTP status when the error came from the API. */
      status?: number;
    };

/** Error codes produced by the extension itself (in addition to `ApiErrorCode`). */
export type BackgroundErrorCode =
  | "no_account"
  | "consent_required"
  | "not_configured"
  | "network_error"
  | "timeout"
  | "not_likeable"
  | "like_not_found"
  | "import_invalid"
  | "auth_failed"
  | "email_flow_missing"
  | "invalid_request"
  | "unknown_error";

export function isBackgroundMessage(value: unknown): value is BackgroundMessage {
  return (
    !!value &&
    typeof value === "object" &&
    typeof (value as { type?: unknown }).type === "string" &&
    (value as { type: string }).type.startsWith("jamful:")
  );
}
