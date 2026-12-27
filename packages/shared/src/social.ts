/**
 * Social v2 API contract (see docs/SOCIAL_V2_SPEC.md).
 *
 * Shared by the worker (`/v2/*` routes), the extension API client, and the website.
 */

/** A user as shown to other users. Never contains email or internal flags. */
export type UserPreview = {
  id: string;
  /** Display form of the unique username, e.g. `hansy` or `swift-otter-482`. */
  username: string;
  /** Packed avatar (`unpackAvatar` in @jamful/avatar), or null until they have sent one. */
  avatar: string | null;
  /** Linked X handle (without @), shown as a verified mark. */
  x_username: string | null;
};

/** The signed-in user's own account. */
export type Me = {
  id: string;
  username: string;
  /** True until the user claims a custom username. */
  username_is_generated: boolean;
  /** As in `UserPreview`. */
  avatar: string | null;
  verified: {
    email: boolean;
    google: boolean;
    /** Handle (or DID) of the person's own AT Protocol account, when connected. */
    bluesky: string | null;
    x_username: string | null;
  };
  /** Epoch ms when the next rename is allowed, or null if allowed now. */
  username_change_available_at: number | null;
};

export type SessionResponse = {
  access_token: string;
  token_type: "Bearer";
  user: Me;
};
export type UsernameUnavailableReason = "invalid" | "reserved" | "taken" | "held";

export type UsernameCheckResponse = {
  available: boolean;
  reason?: UsernameUnavailableReason;
};

export type FriendsResponse = { friends: UserPreview[] };

export type BlocksResponse = {
  blocked: UserPreview[];
};

/* ---- Friend codes ---- */

/** No 0, 1, I, L or O, which look alike. */
export const FRIEND_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const FRIEND_CODE_LENGTH = 6;
export const MAX_FRIEND_CODES_PER_HOUR = 30;
const FRIEND_CODE_PATTERN = new RegExp(`^[${FRIEND_CODE_ALPHABET}]{${FRIEND_CODE_LENGTH}}$`);

/** The code in what someone typed or pasted: in any case, with spaces or dashes, or a whole link. */
export function readFriendCode(typed: string): string | null {
  const code = (typed.trim().split(/[?#]/)[0]!.split("/").filter(Boolean).at(-1) ?? "").replace(/[\s-]/g, "").toUpperCase();
  return FRIEND_CODE_PATTERN.test(code) ? code : null;
}

/** `GET /v2/friend-code`: your own. It never changes. The link is `${siteUrl}/add/${code}`. */
export type FriendCodeResponse = { code: string };

/** `GET /v2/friend-code/:code`: whose it is. Public, for the website. */
export type FriendCodeOwnerResponse = { owner: UserPreview };

/** `POST /v2/friends`: makes both friends at once. */
export type AddFriendRequest = { code: string };
/** `added` is false when they were friends already. */
export type AddFriendResponse = { friend: UserPreview; added: boolean };

export type FeedGame = {
  url: string;
  name: string;
  /** As in `GameFacts`. */
  cover: string | null;
};

export type FeedEntryV2 = {
  friend: UserPreview;
  game: FeedGame;
  join_url: string | null;
  session_id: string;
  started_at: number;
};

export type FeedResponse = {
  entries: FeedEntryV2[];
};

/** Error body returned by every `/v2` route on failure. */
export type ApiErrorResponse = {
  error: ApiErrorCode;
  message: string;
};

export type ApiErrorCode =
  | "unauthorized"
  | "invalid_request"
  | "not_found"
  | "rate_limited"
  | "misconfigured"
  | "username_invalid"
  | "username_reserved"
  | "username_taken"
  | "username_change_too_soon"
  | "user_not_found"
  | "cannot_add_self"
  | "friend_code_not_found"
  | "email_invalid"
  | "email_in_use"
  | "code_invalid"
  | "code_expired"
  | "x_auth_failed"
  | "x_account_in_use"
  | "google_account_in_use"
  | "bluesky_account_in_use"
  | "handle_not_found"
  | "only_sign_in"
  | "sign_in_failed"
  | "library_full"
  | "cannot_follow_self"
  | "too_many_follows"
  | "squad_full"
  | "not_in_squad"
  /** Only friends can be invited to a squad. */
  | "not_friends"
  /** Unexpected server failure (HTTP 500). Added by the worker agent. */
  | "internal_error";

/** Username rules, shared so the UI can validate before calling the API. */
export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 20;
/** Custom usernames: lowercase letters, digits, underscore. Matched case-insensitively. */
export const CUSTOM_USERNAME_PATTERN = /^[a-z0-9_]{3,20}$/;
/** Generated usernames contain hyphens, which custom usernames can never contain. */
export const GENERATED_USERNAME_PATTERN = /^[a-z]+-[a-z]+-\d{3,4}$/;
export const USERNAME_RENAME_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
export const USERNAME_HOLD_MS = 30 * 24 * 60 * 60 * 1000;
export const EMAIL_CODE_TTL_MS = 10 * 60 * 1000;
export const EMAIL_CODE_MAX_ATTEMPTS = 5;

/** `PUT /v2/me/avatar`, with a string from `packAvatar`. Returns `Me`. */
export type SetAvatarRequest = { avatar: string };
export const AVATAR_MAX_LENGTH = 4_000;

/* ---- Website to extension (`externally_connectable`) ---- */

/** Only the website's own origin is answered. */
export type ExternalMessage =
  | { type: "jamful:ping" }
  /** Signed out, the code is kept and used after signing up. */
  | { type: "jamful:add-friend"; code: string }
  /** From `OAUTH_DONE_PATH`, with what is in its address. */
  | { type: "jamful:signed-in"; flow: string; code: string }
  | { type: "jamful:relation"; username: string }
  | { type: "jamful:follow"; username: string; follow: boolean }
  /** Opens a game in a new tab, so Jamful knows which game that tab is on. */
  | { type: "jamful:play"; url: string; title: string }
  /** Opens your saved games. */
  | { type: "jamful:open-games" }
  /** Opens the popup on the sign-up screen, or a tab with it where a browser won't open the popup. */
  | { type: "jamful:sign-up" };

export type ExternalPingResponse = { ok: true; version: string };
export type ExternalError = { ok: false; error: string };
export type ExternalAddFriendResponse = { ok: true; friend: UserPreview } | ExternalError;

/** What you are to the person whose profile is open. */
export type Relation = {
  /** False: nothing below means anything, and actions answer `no_account`. */
  signed_up: boolean;
  self: boolean;
  friend: boolean;
  following: boolean;
  /** Friends only. */
  playing: FeedGame | null;
};

/** Answer to `relation` and `follow`: how things are now. */
export type ExternalRelationResponse = { ok: true; relation: Relation } | ExternalError;
export type ExternalOkResponse = { ok: true } | ExternalError;

/**
 * Body of `/v2` routes that return no data: unfriend, block, unblock, presence heartbeat/stop, email start, account delete.
 */
export type OkResponse = { ok: true };

/**
 * `GET /v2/me` returns a fresh 30-day access token in this response header.
 * Clients should store it, so active sessions never expire. Exposed via CORS.
 */
export const ACCESS_TOKEN_REFRESH_HEADER = "X-Jamful-Access-Token";

/** `POST /v2/auth/x/authorize-url` body. `redirect_uri` must be `https://*.chromiumapp.org/...`. */
export type XAuthorizeUrlRequest = {
  code_challenge: string;
  state: string;
  redirect_uri: string;
};

export type XAuthorizeUrlResponse = { authorization_url: string };

/** `POST /v2/auth/x/token` body. Send a Bearer token to link X to the current account. */
export type XTokenRequest = {
  code: string;
  code_verifier: string;
  redirect_uri: string;
};

/** `GET /v2/dev/outbox?email=` (local dev only, 404 elsewhere). */
export type DevOutboxResponse = { code: string };

/* ---- Jamful's own games ---- */

/** What Jamful knows of a game, if it knows it. */
export type GameFacts = {
  genres: string[];
  /** Cover file name under the site's `/covers/`, or null. */
  cover: string | null;
};

export type RandomGame = GameFacts & { url: string; title: string };

/**
 * `GET /v2/random`: up to `RANDOM_BATCH` games that Jamful approved, for Random game to go through.
 * Fewer means that is all there are. Public: no account needed, and none is sent.
 */
export type RandomGamesResponse = { games: RandomGame[] };

export const RANDOM_BATCH = 50;

/* ---- Anonymous usage reports (POST /v2/usage) ---- */

/**
 * Anonymous daily usage report. `POST /v2/usage`, no auth, returns `OkResponse`.
 *
 * Privacy rules (docs/SOCIAL_V2_SPEC.md section 2):
 * - The extension sends at most one report per finished UTC day, with no
 *   `Authorization` header and no install, account or session identifier.
 * - The server adds the report to per-day counters and discards it. It never
 *   stores a report, and never stores anything that links a report to a user.
 * - Unique counts work without identifiers: the extension knows locally whether
 *   this is its first report (or first play of a game) in the ISO week or
 *   calendar month and sends that as a flag; the server sums the flags.
 *
 * Weeks are ISO weeks (Monday to Sunday) and days and months are calendar
 * days and months, all in UTC.
 */
export type UsageReportRequest = {
  /** The UTC day the report covers, `YYYY-MM-DD`. Must be a finished day, at most `USAGE_MAX_DAY_AGE_DAYS` old. */
  day: string;
  /** True when this is the browser's first active day of its ISO week. Summed over a week = weekly active installs. */
  first_this_week: boolean;
  /** True when this is the browser's first active day of its calendar month. */
  first_this_month: boolean;
  /** How many games are liked, as a bucket. */
  library: UsageCountBucket;
  browser: UsageBrowser;
  /** Extension version from the manifest, e.g. `1.4.0`. */
  version: string;
  /** Games played, liked or unliked that day. At most `USAGE_MAX_GAMES`. May be empty. */
  games: UsageReportGame[];
};

export type UsageReportGame = {
  /**
   * Normalized page URL of the liked game (origin + path, no query or hash).
   * Private and local addresses are never sent, and the server drops them if they are.
   */
  url: string;
  /** Present when the game was played that day. */
  play?: UsageReportPlay;
  /** True when the game was liked that day (and not unliked again the same day). */
  liked?: boolean;
  /** True when the game was unliked that day (and not liked again the same day). */
  unliked?: boolean;
};

export type UsageReportPlay = {
  /** Play time that day, as a bucket of minutes. */
  time: UsagePlayTimeBucket;
  /** Play sessions started that day, 0 to `USAGE_MAX_SESSIONS`. */
  sessions: number;
  /** True when this browser had never played the game before that day. */
  first_ever: boolean;
  /** True when this is the browser's first play of the game in its ISO week. */
  first_this_week: boolean;
  /** True when this is the browser's first play of the game in its calendar month. */
  first_this_month: boolean;
  /** Only meaningful with `first_this_week`: the game was also played in the previous ISO week. */
  played_last_week: boolean;
};

/** Minutes of play in a day: `[lower, upper)`. */
export const USAGE_PLAY_TIME_BUCKETS = ["0-5", "5-15", "15-30", "30-60", "60-120", "120+"] as const;
export type UsagePlayTimeBucket = (typeof USAGE_PLAY_TIME_BUCKETS)[number];

export function usagePlayTimeBucket(playMs: number): UsagePlayTimeBucket {
  const minutes = playMs / 60_000;
  if (!(minutes >= 5)) return "0-5";
  if (minutes < 15) return "5-15";
  if (minutes < 30) return "15-30";
  if (minutes < 60) return "30-60";
  if (minutes < 120) return "60-120";
  return "120+";
}

export const USAGE_COUNT_BUCKETS = ["0", "1-2", "3-9", "10+"] as const;
export type UsageCountBucket = (typeof USAGE_COUNT_BUCKETS)[number];

export function usageCountBucket(count: number): UsageCountBucket {
  if (!(count >= 1)) return "0";
  if (count < 3) return "1-2";
  if (count < 10) return "3-9";
  return "10+";
}

export const USAGE_BROWSERS = ["chrome", "firefox", "safari", "edge", "other"] as const;
export type UsageBrowser = (typeof USAGE_BROWSERS)[number];

export const USAGE_MAX_GAMES = 100;
export const USAGE_MAX_SESSIONS = 50;
/** A report is accepted for a finished UTC day at most this many days back. */
export const USAGE_MAX_DAY_AGE_DAYS = 35;
/** Extension version strings accepted in a report. */
export const USAGE_VERSION_PATTERN = /^\d{1,5}(\.\d{1,5}){0,3}$/;
/** Per IP. High because a school or household shares one address. */
export const MAX_USAGE_REPORTS_PER_HOUR = 120;

/* ---- Signing in with Google, X or Bluesky (POST /v2/auth/oauth/*) ---- */

/**
 * The sign-in happens in an ordinary tab, so it works in every browser and
 * needs no extra permission:
 *
 * 1. The extension makes a random `claim_verifier`, calls `start` with its
 *    SHA-256 and opens `authorization_url` in a tab.
 * 2. The provider sends that tab to `/v2/auth/oauth/:provider/callback`, which
 *    sends it on to `OAUTH_DONE_PATH` on the website with `#flow=...&code=...`,
 *    or `#error=cancelled` / `#error=failed`.
 * 3. The extension reads the code from that tab (the page messages it where
 *    `externally_connectable` exists; elsewhere `activeTab` shows the address
 *    when the person opens the popup) and calls `claim`.
 *
 * `claim` needs the code, which only the browser that signed in has, and the
 * verifier, which only the extension that started has. So nobody can start a
 * sign-in, have someone else finish it, and collect their account.
 *
 * "Bluesky" is any AT Protocol account, wherever it is hosted. Its records then live in that account
 * instead of one Jamful makes. `DELETE /v2/me/bluesky` disconnects it and returns `Me`.
 */
export const OAUTH_PROVIDERS = ["google", "x", "bluesky"] as const;
export type OAuthProvider = (typeof OAUTH_PROVIDERS)[number];
export const OAUTH_DONE_PATH = "/signed-in";
export const OAUTH_FLOW_TTL_MS = 10 * 60 * 1000;

/** Send a Bearer token to add this way of signing in to the current account. */
export type OAuthStartRequest = {
  provider: OAuthProvider;
  /** base64url SHA-256 of `claim_verifier`. */
  claim_challenge: string;
  /** Bluesky only: whose account it is, such as `juno.bsky.social`. */
  handle?: string;
};

export type OAuthStartResponse = { flow: string; authorization_url: string };

/** Returns `SessionResponse`. Works once. Needs the Bearer token again when adding. */
export type OAuthClaimRequest = { flow: string; code: string; claim_verifier: string };

/* ---- Saved games (accounts only) ---- */

export type SavedGame = {
  /** Origin and path only. */
  url: string;
  title: string;
  saved_at: number;
};

/** `GET /v2/saved`, newest first. Only ever the caller's own. */
export type SavedGamesResponse = { games: (SavedGame & GameFacts & { curated_at: number | null })[] };

/** `POST /v2/saved`. Adds or updates up to `SAVED_MAX_BATCH`. Returns `OkResponse`. */
export type SaveGamesRequest = { games: SavedGame[] };

/** `POST /v2/saved/remove`. Returns `OkResponse`. */
export type RemoveSavedGamesRequest = { urls: string[] };

export const SAVED_MAX_BATCH = 100;
export const SAVED_MAX_GAMES = 2000;

/* ---- Curated by players: the saved games someone chose to show everyone ---- */

/** `PUT /v2/saved/curated`. The game has to be saved already. Returns `OkResponse`. */
/** `curated_at`: when it was curated before, to put one back where it was. Never later than now. */
export type SetCuratedRequest = { url: string; curated: boolean; curated_at?: number };

export type SharedGame = GameFacts & { url: string; title: string; curated_at: number };

/** `GET /v2/people/:username`: a public profile, newest first. No account needed. */
export type ProfileResponse = { user: UserPreview; followers: number; games: SharedGame[] };

export const DISCOVER_MAX_GAMES = 20;

/**
 * `GET /v2/discover`: at most `DISCOVER_MAX_GAMES` games, balanced between your friends and the people
 * you follow, newest first, without any you have saved. New ones arrive once a day, at midnight UTC.
 */
export type DiscoverResponse = { games: (SharedGame & { people: UserPreview[] })[] };

/* ---- Following ---- */

/** `GET /v2/following`: people you follow, by username. Who follows you is never listed. */
export type FollowsResponse = { following: UserPreview[] };

/** `POST /v2/following`. Returns the person followed. */
export type FollowRequest = { username: string };

export const MAX_FOLLOWING = 2000;
export const MAX_FOLLOWS_PER_HOUR = 60;
