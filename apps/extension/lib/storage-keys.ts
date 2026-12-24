/**
 * Every `browser.storage.local` key the extension uses. The background is the
 * only writer of these keys; UI code reads them through the stores in
 * `lib/stores.ts` and changes them through the functions in `lib/client.ts`.
 */
export const STORAGE_KEYS = {
  /** `string`. JWT for `/v2`. Name kept from v1 so existing installs keep their account. */
  accessToken: "accessToken",
  /** `StoredAccount` (lib/account-state.ts): cached `Me` and session-expired flag. */
  account: "account",
  /** `StoredLikes` (lib/likes-state.ts): `{ version: 1, items: Record<id, LikeRecord> }`. */
  likes: "likes",
  /** `PlayState` from extension-core: the current local play session. */
  playState: "playState",
  /** `Visit | null` (lib/state.ts): the game being visited. */
  visit: "visit",
  /** `string[]`. Addresses Next has shown, oldest first. */
  seenGames: "seenGames",
  /** `MutedPerson[]` (lib/state.ts). */
  muted: "muted",
  /** `string`. Invite code accepted on the website while signed out. */
  pendingInvite: "pendingInvite",
  /** `FeedCache` (lib/feed-cache.ts). */
  feedCache: "feedCacheV2",
  /** `FriendsCache` (lib/friends-cache.ts). */
  friendsCache: "friendsCache",
  /** `boolean`. Invisible mode: never send presence. Key kept from v1. */
  presenceInvisible: "presenceInvisible",
  /** `EmailFlow | null` (lib/email-flow.ts): pending email code flow, survives popup close. */
  emailFlow: "emailFlow",
  /** `boolean`. Anonymous daily usage reports; absent means on. Off: nothing recorded or sent. */
  usageSharing: "usageSharing",
  /** `UsageLog` from extension-core: per-UTC-day activity waiting to be reported. */
  usageLog: "usageLog",
  /** `number` (epoch ms). Set after a failed usage report send: no new attempt before this time. */
  usageRetryAfter: "usageRetryAfter",
} as const;
