/**
 * Every `browser.storage.local` key the extension uses. The background is the
 * only writer of these keys; UI code reads them through the stores in
 * `lib/stores.ts` and changes them through the functions in `lib/client.ts`.
 * Shapes are in `lib/state.ts` unless another file is named.
 */
export const STORAGE_KEYS = {
  /** `string`. JWT for Jamful's server. */
  accessToken: "accessToken",
  /** `StoredAccount`: cached `Me` and session-expired flag. */
  account: "account",
  /** `StoredLikes`: saved games. */
  likes: "likes",
  /** `SavedSync`: how the saved games stand with the account. */
  savedSync: "savedSync",
  /** `PlayState` from extension-core: the current local play session. */
  playState: "playState",
  /** `Visit | null`: the game being visited. */
  visit: "visit",
  /** `UnsentEnd[]`: visits that are over, still to be told to the server. */
  unsentEnds: "unsentEnds",
  /** `string[]`. Addresses Random game has shown, oldest first. */
  seenGames: "seenGames",
  /** `RandomBatch`: the games Random game goes through, from the server. */
  randomGames: "randomGames",
  /** `StoredAvatar`: this browser's own avatar. */
  avatar: "avatar",
  /** `string`. Your own friend code, which never changes. */
  friendCode: "friendCode",
  /** `FeedCache`. */
  feedCache: "feedCache",
  /** `FriendsCache`. */
  friendsCache: "friendsCache",
  /** `SquadSnapshot`: the squad and any invite, as last heard. */
  squad: "squad",
  /** `FollowedMove | null`: the squad's last move this browser went along with. */
  followedMove: "followedMove",
  /** `EmailFlow | null`: pending email code flow, survives popup close. */
  emailFlow: "emailFlow",
  /** `OAuthFlow | null`: a sign-in with Google, X or Bluesky under way in a tab. */
  oauthFlow: "oauthFlow",
  /** `boolean`. Usage stats; absent means they were not asked yet. Nothing is recorded or sent unless it is true. */
  usageSharing: "usageSharing",
  /** `Stats` in lib/background/stats.ts: who this browser is in the stats, and what is still to be sent. */
  stats: "stats",
  /** `StatsPlay` in lib/background/stats.ts: the game being played, until it counts as played. */
  statsPlay: "statsPlay",
} as const;

/** Keys in `browser.storage.session`, gone when the browser closes, as tab ids are. */
export const SESSION_KEYS = {
  /** Tabs Jamful sent somewhere (lib/background/tabs.ts). */
  openedTabs: "openedTabs",
  /** `number`. The tab the squad's game is in. */
  squadTab: "squadTab",
  /** `PopupStart`. Where the popup opens next time, once (`takePopupStart` in lib/client.ts). */
  popupStart: "popupStart",
  /** Tabs whose toolbar button is amber (lib/background/playing.ts). */
  amberTabs: "amberTabs",
} as const;
