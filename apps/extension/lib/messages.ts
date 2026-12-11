/**
 * Typed messages between extension pages (popup, library) and the background.
 *
 * Every message is `{ type, ...params }` and every reply is a `BackgroundReply`.
 * UI code should call the wrappers in `lib/client.ts` instead of sending these directly.
 */
import type {
  BlocksResponse,
  FriendRequestPolicy,
  InviteResponse,
  Me,
  SendFriendRequestResponse,
  UsernameCheckResponse,
} from "@jamful/shared";
import type { LikePatch, LikeRecord } from "@jamful/extension-core";
import type { EmailFlow, FeedCache, FriendsCache } from "./state";

/** Tab facts captured by the page that has the `activeTab` grant (the popup). */
export type TabSnapshot = {
  tabId: number;
  windowId: number;
  url: string;
  title: string | null;
  favIconUrl: string | null;
};

export type LikeTabResult = {
  like: LikeRecord;
  /** False when the like already existed. */
  created: boolean;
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

export type XAuthResult = {
  me: Me;
  /**
   * True when the session now belongs to a different account than before
   * (X was already linked to another Jamful account, or this was a recovery).
   */
  switchedAccount: boolean;
};

/** Message type → [params, result]. */
export type BackgroundApi = {
  // Likes (the background is the only writer)
  "jamful:like-tab": [{ tab: TabSnapshot }, LikeTabResult];
  /** Remember a page to add once its site permission is granted (the popup may close on the browser prompt). */
  "jamful:add-when-allowed": [{ tab: TabSnapshot }, null];
  "jamful:cancel-pending-add": [Record<string, never>, null];
  "jamful:unlike": [{ id: string }, RemovedLike | null];
  "jamful:restore-like": [{ removed: RemovedLike }, LikeRecord];
  "jamful:update-like": [{ id: string; patch: LikePatch }, LikeRecord];
  "jamful:import-likes": [{ json: string }, ImportLikesResult];
  "jamful:reconcile-permissions": [Record<string, never>, null];

  // Account
  "jamful:ensure-account": [Record<string, never>, Me];
  "jamful:refresh-me": [Record<string, never>, Me | null];
  "jamful:x-auth": [{ mode: "link" | "recover" }, XAuthResult];
  "jamful:email-start": [{ purpose: EmailFlow["purpose"]; email: string }, EmailFlow];
  "jamful:email-confirm": [{ code: string }, { me: Me; switchedAccount: boolean }];
  "jamful:email-cancel": [Record<string, never>, null];
  "jamful:sign-out": [Record<string, never>, null];
  "jamful:delete-account": [Record<string, never>, null];
  "jamful:set-friend-policy": [{ policy: FriendRequestPolicy }, Me];
  "jamful:check-username": [{ name: string }, UsernameCheckResponse];
  "jamful:claim-username": [{ username: string }, Me];

  // Settings
  "jamful:set-invisible": [{ invisible: boolean }, null];
  /** Anonymous daily usage reports on or off. Off deletes what was recorded and not yet sent. */
  "jamful:set-usage-sharing": [{ enabled: boolean }, null];

  // Feed and friends
  "jamful:refresh-feed": [{ force?: boolean }, FeedCache];
  "jamful:refresh-friends": [Record<string, never>, FriendsCache];
  "jamful:send-friend-request": [{ username: string }, SendFriendRequestResponse];
  "jamful:accept-friend-request": [{ userId: string }, null];
  "jamful:decline-friend-request": [{ userId: string }, null];
  "jamful:cancel-friend-request": [{ userId: string }, null];
  "jamful:remove-friend": [{ userId: string }, null];
  "jamful:get-blocks": [Record<string, never>, BlocksResponse];
  "jamful:block-user": [{ userId: string }, null];
  "jamful:unblock-user": [{ userId: string }, null];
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
  | "tab_unavailable"
  | "not_likeable"
  | "like_not_found"
  | "import_invalid"
  | "auth_cancelled"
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
