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
  /** `SelfPresence` (lib/self-presence.ts): what this user is currently sharing. */
  selfPresence: "selfPresenceV2",
  /** `FeedCache` (lib/feed-cache.ts). */
  feedCache: "feedCacheV2",
  /** `FriendsCache` (lib/friends-cache.ts). */
  friendsCache: "friendsCache",
  /** `boolean`. Invisible mode: never send presence. Key kept from v1. */
  presenceInvisible: "presenceInvisible",
  /** `EmailFlow | null` (lib/email-flow.ts): pending email code flow, survives popup close. */
  emailFlow: "emailFlow",
  /**
   * `string[]`. Host patterns the user has allowed at least once. Chrome hands such a
   * permission back without a prompt when it is asked for again, even after Jamful
   * released it, so the UI uses this to know whether a prompt will really appear.
   */
  allowedBefore: "allowedBefore",
  /** `boolean`. Anonymous daily usage reports; absent means on. Off: nothing recorded or sent. */
  usageSharing: "usageSharing",
  /** `UsageLog` from extension-core: per-UTC-day activity waiting to be reported. */
  usageLog: "usageLog",
  /** `number` (epoch ms). Set after a failed usage report send: no new attempt before this time. */
  usageRetryAfter: "usageRetryAfter",
} as const;

/** v1 keys removed on startup. */
export const LEGACY_STORAGE_KEYS = ["xUsername", "xAvatarUrl", "popupFeedCache", "popupSelfPresence"] as const;
