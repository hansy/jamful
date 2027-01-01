/**
 * Typed messages between extension pages (popup, library) and the background.
 *
 * Every message is `{ type, ...params }` and every reply is a `BackgroundReply`.
 * UI code should call the wrappers in `lib/client.ts` instead of sending these directly.
 */
import type {
  AddFriendResponse,
  DiscoverResponse,
  Me,
  OAuthProvider,
  RandomGame,
  Relation,
  SquadState,
  UserPreview,
  UsernameCheckResponse,
} from "@jamful/shared";
import type { LikeRecord } from "@jamful/extension-core";
import type { EmailFlow, PeopleList, PeoplePage, SignedIn } from "./state";

/** What the tab under the popup is on. */
export type Here = {
  tabId: number;
  /** The game, or any other web page Jamful can see. Null on a new tab. */
  page: { url: string; title: string; iconUrl: string | null; cover: string | null } | null;
  /** It is a game: saved, or opened by Jamful. */
  isGame: boolean;
  /** Its id in `likesStore` when it is saved. */
  likeId: string | null;
};

/** What `unlike` removed, so the UI can offer undo with `restoreLike`. */
export type RemovedLike = {
  record: LikeRecord;
  /** Cover as a data URL, or null. */
  cover: string | null;
};

/** What took them to a game. `direct` is their own way there. */
export const PLAY_SOURCES = ["random", "discover", "saved", "friend", "squad", "profile", "direct"] as const;
export type PlaySource = (typeof PLAY_SOURCES)[number];

/** What is done on a page without the background having a part in it, and what `detail` says about it in the stats. */
export const PAGE_EVENTS = {
  popup_opened: null,
  screen_opened: "screen",
  searched: "screen",
  filtered: "by",
  sorted: "by",
  friend_code_copied: null,
} as const;
export type PageEvent = keyof typeof PAGE_EVENTS;

/** Message type → [params, result]. "Like" in code is "saved game" on screen. */
export type BackgroundApi = {
  // Where you are, and going elsewhere
  "jamful:here": [{ tabId: number }, Here];
  /** Random game, when not in a squad with someone. */
  "jamful:random": [{ tabId: number | null; fromPopup: boolean }, { url: string }];
  /** `source` is only there for a game, not for a page of the website. */
  "jamful:open": [{ url: string; title?: string; fromPopup: boolean; source?: PlaySource }, null];

  // Saved games (the background is the only writer, and keeps the account's copy in step)
  "jamful:like": [{ tabId: number }, LikeRecord];
  /** Save a game you are not on: from Discover. */
  "jamful:like-game": [RandomGame, LikeRecord];
  /** `undo`: it was only just saved, and that is being taken back. */
  "jamful:unlike": [{ id: string; undo?: boolean }, RemovedLike | null];
  "jamful:restore-like": [{ removed: RemovedLike }, LikeRecord];
  "jamful:pin": [{ id: string; pinned: boolean }, LikeRecord];
  /** The star. Needs an account (`no_account`). Resolves once the server has it. */
  /** `since`: when it was curated before, for taking back an unstar. */
  "jamful:curate": [{ id: string; curated: boolean; since?: number | null }, LikeRecord];
  /** Take over what changed in the account elsewhere, for the games page. The popup's `refresh-social` does it now and then. */
  "jamful:refresh-saved": [Record<string, never>, null];
  "jamful:get-discover": [Record<string, never>, DiscoverResponse];

  // Account
  "jamful:refresh-me": [Record<string, never>, Me | null];
  /** Signing up and signing in are the same: an emailed code. */
  "jamful:sign-in": [{ email: string }, EmailFlow];
  "jamful:sign-in-code": [{ code: string }, SignedIn];
  "jamful:sign-in-cancel": [Record<string, never>, null];
  /** Opens the provider in a tab. Signed in, it adds that way of signing in. */
  "jamful:oauth-start": [{ provider: OAuthProvider; handle?: string }, null];
  /** The popup was opened on the page a sign-in ends on: finish it. Null when it is not that page. */
  "jamful:oauth-claim": [{ tabId: number }, SignedIn | null];
  "jamful:disconnect-bluesky": [Record<string, never>, Me];
  "jamful:sign-out": [Record<string, never>, null];
  "jamful:delete-account": [Record<string, never>, null];
  "jamful:check-username": [{ name: string }, UsernameCheckResponse];
  "jamful:claim-username": [{ username: string }, Me];
  /** `packAvatar` output. Kept on this browser whatever happens; rejects when an account's copy could not be sent. */
  "jamful:set-avatar": [{ avatar: string }, null];

  // Settings
  "jamful:set-hidden": [{ hidden: boolean }, Me];
  /** Usage stats on or off. Off deletes what was recorded and not yet sent. */
  "jamful:set-usage-sharing": [{ enabled: boolean }, null];
  /** For the stats. `detail` is a word of Jamful's own, never anything typed or anyone's name. */
  "jamful:page-event": [{ event: PageEvent; detail?: string }, null];

  // People. All but `search-people`, `find-person` and `get-friend-code` end by refreshing `friendsStore` and `feedStore`.
  "jamful:refresh-social": [Record<string, never>, null];
  /** Adds the next page of one list to `friendsStore`. */
  "jamful:more-people": [{ list: PeopleList }, null];
  /** One page of those on a list with `words` in their username. For lists too long to have here. */
  "jamful:search-people": [{ list: PeopleList; words: string; after?: string }, PeoplePage];
  /** By exact username. Rejects with `user_not_found`. */
  "jamful:find-person": [{ username: string }, { user: UserPreview; relation: Relation }];
  "jamful:follow": [{ username: string }, UserPreview];
  "jamful:unfollow": [{ userId: string }, null];
  /** `code` as typed. Rejects with `friend_code_not_found`. */
  "jamful:add-friend": [{ code: string }, AddFriendResponse];
  "jamful:remove-friend": [{ userId: string }, null];
  "jamful:get-friend-code": [Record<string, never>, string];

  // Squad. Each stores the new state in `squadStore` and follows the squad when it has moved.
  "jamful:squad-sync": [{ fromPopup: boolean }, SquadState];
  /** Starts a squad when you have none, on the game in `tabId` if there is one. */
  "jamful:squad-invite": [{ userId: string; tabId: number | null }, SquadState];
  "jamful:squad-join": [{ squadId: string; tabId: number | null; fromPopup: boolean }, SquadState];
  "jamful:squad-decline": [{ squadId: string }, SquadState];
  "jamful:squad-leave": [Record<string, never>, SquadState];
  "jamful:squad-ready": [{ ready: boolean; tabId: number | null; fromPopup: boolean }, SquadState];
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
      /** `ApiErrorCode`, or one of the extension's own (`lib/user-facing-errors.ts`). */
      code: string;
      /** Safe, user-facing message. */
      message: string;
      /** HTTP status when the error came from the API. */
      status?: number;
    };

export function isBackgroundMessage(value: unknown): value is BackgroundMessage {
  return (
    !!value &&
    typeof value === "object" &&
    typeof (value as { type?: unknown }).type === "string" &&
    (value as { type: string }).type.startsWith("jamful:")
  );
}
