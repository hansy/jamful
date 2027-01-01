/**
 * API contract (see docs/API.md).
 *
 * Shared by the worker (`/*` routes), the extension API client, and the website.
 */

/** A user as shown to other users. Never how they sign in, nor internal flags. */
export type UserPreview = {
  id: string;
  /** Display form of the unique username, e.g. `hansy` or `swift-otter-482`. */
  username: string;
  /** Packed avatar (`unpackAvatar` in @jamful/avatar), or null until they have sent one. */
  avatar: string | null;
};

/** The signed-in user's own account. */
export type Me = {
  id: string;
  username: string;
  /** True until the user claims a custom username. */
  username_is_generated: boolean;
  /**
   * No Jamful account yet: made without asking the first time someone needed the server, and there is
   * no way to sign in to it. The username can't be changed.
   */
  anonymous: boolean;
  /** As in `UserPreview`. */
  avatar: string | null;
  /** Friends don't see them playing. Set with `PUT /me/hidden` `{ hidden }`, which returns `Me`. */
  hidden: boolean;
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
  /** This made the Jamful account, rather than sign in to one there already was. */
  created: boolean;
};
export type UsernameUnavailableReason = "invalid" | "reserved" | "taken" | "held";

export type UsernameCheckResponse = {
  available: boolean;
  reason?: UsernameUnavailableReason;
};

/** Friends, people you follow and curated games come this many at a time. */
export const PEOPLE_PAGE = 50;
export const PROFILE_PAGE = 60;

/** `GET /friends`: by username. `next`: what `?after=` takes for the ones that follow, null at the end. */
export type FriendsResponse = { friends: UserPreview[]; next: string | null };

/* ---- Friend codes ---- */

/** No 0, 1, I, L or O, which look alike. */
export const FRIEND_CODE_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
export const FRIEND_CODE_LENGTH = 8;
export const MAX_FRIEND_CODES_PER_HOUR = 30;
const FRIEND_CODE_PATTERN = new RegExp(`^[${FRIEND_CODE_ALPHABET}]{${FRIEND_CODE_LENGTH}}$`);

/** The code in what someone typed: in any case, with spaces or dashes. */
export function readFriendCode(typed: string): string | null {
  const code = typed.replace(/[\s-]/g, "").toUpperCase();
  return FRIEND_CODE_PATTERN.test(code) ? code : null;
}

/** `GET /friend-code`: your own. It never changes. */
export type FriendCodeResponse = { code: string };

/** `POST /friends`: makes both friends at once. */
/** `added` is false when they were friends already. */
export type AddFriendResponse = { friend: UserPreview; added: boolean };

export type FeedGame = {
  url: string;
  name: string;
  /** As in `GameFacts`. */
  cover: string | null;
};

export type FeedEntry = {
  friend: UserPreview;
  game: FeedGame;
  started_at: number;
};

export type FeedResponse = {
  entries: FeedEntry[];
};

/** `error` in the `{ error, message }` that every route answers with on failure. */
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
export const USERNAME_MAX_LENGTH = 18;
/**
 * Lowercase letters, digits and hyphens, with a letter or digit at each end: what an AT Protocol handle
 * allows before its domain, so `alice` can be `alice.jamful.social`. Matched case-insensitively.
 */
export const USERNAME_PATTERN = /^[a-z0-9][a-z0-9-]{1,16}[a-z0-9]$/;

/**
 * The username an X name or an AT Protocol handle becomes here. X allows underscores, which handles don't, so
 * each turns into a hyphen, or is dropped at either end. A custom domain counts up to its first dot. The result
 * can still be too long, too short or taken.
 */
export function usernameFrom(name: string): string {
  return name
    .split(".")[0]!
    .toLowerCase()
    .replace(/_/g, "-")
    .replace(/^-+|-+$/g, "");
}

export const USERNAME_RENAME_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
export const USERNAME_HOLD_MS = 30 * 24 * 60 * 60 * 1000;
export const EMAIL_CODE_TTL_MS = 10 * 60 * 1000;
export const EMAIL_CODE_MAX_ATTEMPTS = 5;

export const AVATAR_MAX_LENGTH = 4_000;

/* ---- Website to extension (`externally_connectable`) ---- */

/** Only the website's own origin is answered. */
export type ExternalMessage =
  | { type: "jamful:ping" }
  /** From `OAUTH_DONE_PATH`, with what is in its address. */
  | { type: "jamful:signed-in"; flow: string; code: string }
  | { type: "jamful:relation"; username: string }
  | { type: "jamful:follow"; username: string; follow: boolean }
  /** Opens a game in a new tab, so Jamful knows which game that tab is on. */
  | { type: "jamful:play"; url: string; title: string }
  /** Opens your saved games. */
  | { type: "jamful:open-games" };

export type ExternalPingResponse = { ok: true; version: string };
export type ExternalError = { ok: false; error: string };

/** What you are to the person whose profile is open. */
export type Relation = {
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
 * Body of routes that return no data: unfriend, presence, email start, account delete.
 */
export type OkResponse = { ok: true };

/**
 * `GET /me` returns a fresh 30-day access token in this response header.
 * Clients should store it, so active sessions never expire. Exposed via CORS.
 */
export const ACCESS_TOKEN_REFRESH_HEADER = "X-Jamful-Access-Token";

/** `GET /dev/outbox?email=` (local dev only, 404 elsewhere). */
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
 * `GET /random`: up to `RANDOM_BATCH` games that Jamful approved, for Random game to go through.
 * Fewer means that is all there are. Public: no account needed, and none is sent.
 */
export type RandomGamesResponse = { games: RandomGame[] };

export const RANDOM_BATCH = 50;

/* ---- Game counts (POST /usage) ---- */

/**
 * One thing a player who shares usage stats did with a game. `POST /usage`, no auth, returns `OkResponse`.
 *
 * Privacy rules (docs/API.md section 2):
 * - It carries no `Authorization` header, and nothing that says which browser or person it is from.
 * - The server adds one to that game's totals for the day and keeps nothing else, not even the time.
 * - Players are counted without identifiers: the extension remembers which games it has told of this
 *   week, and tells of each only once.
 */
export type UsageEventRequest = {
  /**
   * Normalized page URL of the game (origin + path, no query or hash).
   * Private and local addresses are never sent, and the server drops them if they are.
   */
  url: string;
  /** `play`: two minutes of it, for the first time in this browser this week (Monday to Sunday, UTC). */
  event: UsageEventName;
  /** Only with `play`: it was played in this browser last week too. */
  returning?: boolean;
};

export const USAGE_EVENTS = ["play", "save", "remove"] as const;
export type UsageEventName = (typeof USAGE_EVENTS)[number];

/** Per IP. High because a school or a phone network can be behind one address. */
export const MAX_USAGE_EVENTS_PER_HOUR = 600;

/* ---- Signing in with Google, X or Bluesky (POST /auth/oauth/*) ---- */

/**
 * The sign-in happens in an ordinary tab, so it works in every browser and
 * needs no extra permission:
 *
 * 1. The extension makes a random `claim_verifier`, calls `start` with its
 *    SHA-256 and opens `authorization_url` in a tab.
 * 2. The provider sends that tab to `/auth/oauth/:provider/callback`, which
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
 * instead of one Jamful makes. `DELETE /me/bluesky` disconnects it and returns `Me`.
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
  /** Bluesky only, for an account on another host: whose it is, such as `juno.example.com`. */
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

/** `GET /saved`, newest first. Only ever the caller's own. */
export type SavedGamesResponse = { games: (SavedGame & GameFacts & { curated_at: number | null })[] };

export const SAVED_MAX_BATCH = 100;
export const SAVED_MAX_GAMES = 2000;

/* ---- Curated by players: the saved games someone chose to show everyone ---- */

/** `PUT /saved/curated`. The game has to be saved already. Returns `OkResponse`. */
/** `curated_at`: when it was curated before, to put one back where it was. Never later than now. */
export type SetCuratedRequest = { url: string; curated: boolean; curated_at?: number };

export type SharedGame = GameFacts & { url: string; title: string; curated_at: number };

/** `GET /people/:username`: a public profile, newest first. No account needed. `next` as for friends. */
export type ProfileResponse = { user: UserPreview; followers: number; games: SharedGame[]; next: string | null };

/** `GET /people/:username/relation`: what you are to someone. */
export type RelationResponse = Pick<Relation, "friend" | "following" | "playing">;

export const DISCOVER_MAX_GAMES = 20;
/** What an anonymous account gets. The server doesn't know what they have saved, so the extension leaves that out. */
export const DISCOVER_ANONYMOUS_GAMES = 100;

/**
 * `GET /discover`: at most `DISCOVER_MAX_GAMES` games, balanced between your friends and the people
 * you follow, newest first, without any you have saved. New ones arrive once a day, at midnight UTC.
 */
export type DiscoverResponse = { games: (SharedGame & { people: UserPreview[] })[] };

/* ---- Following ---- */

/** `GET /following`: people you follow, by username. Who follows you is never listed. `next` as for friends. */
export type FollowsResponse = { following: UserPreview[]; next: string | null };

export const MAX_FOLLOWING = 2000;
export const MAX_FOLLOWS_PER_HOUR = 60;
