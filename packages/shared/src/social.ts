/**
 * Social v2 API contract (see docs/SOCIAL_V2_SPEC.md).
 *
 * Shared by the worker (`/v2/*` routes), the extension API client, and the
 * website invite page. Keep changes additive and mention them in your report.
 */

/** A user as shown to other users. Never contains email or internal flags. */
export type UserPreview = {
  id: string;
  /** Display form of the unique username, e.g. `hansy` or `swift-otter-482`. */
  username: string;
  avatar_url: string | null;
  /** Linked X handle (without @), shown as a verified mark. */
  x_username: string | null;
};

export type FriendRequestPolicy = "anyone" | "invite_only";

/** The signed-in user's own account. */
export type Me = {
  id: string;
  username: string;
  /** True until the user claims a custom username. */
  username_is_generated: boolean;
  avatar_url: string | null;
  verified: {
    email: boolean;
    x_username: string | null;
  };
  /** True once email or X is verified; required to claim a custom username. */
  can_customize_username: boolean;
  /** Epoch ms when the next rename is allowed, or null if allowed now. */
  username_change_available_at: number | null;
  settings: {
    friend_requests: FriendRequestPolicy;
  };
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

export type FriendRequest = {
  user: UserPreview;
  created_at: number;
};

export type FriendsResponse = {
  friends: UserPreview[];
  incoming: FriendRequest[];
  outgoing: FriendRequest[];
};

export type SendFriendRequestResponse = {
  /** `accepted` when the other person had already sent a request (crossed requests). */
  status: "sent" | "accepted";
};

export type BlocksResponse = {
  blocked: UserPreview[];
};

export type InviteResponse = {
  code: string;
  /** Full shareable URL, `${siteUrl}/add/${code}`. */
  url: string;
  expires_at: number;
};

/** Public preview of an invite, for the website landing page. */
export type InvitePreviewResponse = {
  inviter: Pick<UserPreview, "username" | "avatar_url">;
};

export type AcceptInviteResponse = {
  status: "accepted";
  friend: UserPreview;
};

export type PresenceHeartbeatRequest = {
  /** Page URL of the game. The server keeps only origin + path. */
  url: string;
  /** Page title, used as the game name when the URL is not in the registry. */
  title?: string;
  /**
   * Optional deep link that joins the player's session. Always empty today;
   * reserved for the developer SDK. Must be same-origin with `url`.
   */
  join_url?: string;
};

export type FeedGame = {
  url: string;
  name: string;
  icon_url: string | null;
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
  /** Incoming friend requests awaiting the user, for the toolbar indicator. */
  pending_requests: number;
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
  | "verification_required"
  | "username_invalid"
  | "username_reserved"
  | "username_taken"
  | "username_change_too_soon"
  | "user_not_found"
  | "already_friends"
  | "cannot_add_self"
  | "too_many_pending_requests"
  | "invite_not_found"
  | "email_invalid"
  | "email_in_use"
  | "code_invalid"
  | "code_expired"
  | "x_auth_failed"
  | "x_account_in_use"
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
export const INVITE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
export const MAX_PENDING_OUTGOING_REQUESTS = 50;
export const MAX_FRIEND_REQUESTS_PER_HOUR = 20;
export const EMAIL_CODE_TTL_MS = 10 * 60 * 1000;
export const EMAIL_CODE_MAX_ATTEMPTS = 5;

/**
 * Private feedback from a player to a game's developer. `POST /v2/feedback`, auth required,
 * returns `OkResponse`. Stored server side for later delivery to the developer; there is no
 * read route for players and no history in the UI.
 */
export type SendFeedbackRequest = {
  /** Page URL of the liked game. The server keeps only origin + path. */
  url: string;
  /** 1 to `FEEDBACK_MAX_LENGTH` characters after trimming. Line breaks are kept. */
  text: string;
};
export const FEEDBACK_MAX_LENGTH = 2000;
export const MAX_FEEDBACK_PER_HOUR = 10;

/** Messages the website sends to the extension via `externally_connectable`. */
export type ExternalMessage =
  | { type: "jamful:ping" }
  | { type: "jamful:accept-invite"; code: string };

export type ExternalPingResponse = { ok: true; version: string };

export type ExternalAcceptInviteResponse =
  | { ok: true; friend: UserPreview }
  | { ok: false; error: string };

/* ---- Additions by the worker agent (additive only) ---------------------- */

/**
 * Body of `/v2` routes that return no data: accept/decline/cancel a request,
 * unfriend, block, unblock, presence heartbeat/stop, email start, account delete.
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

/* ---- Curated games (GET /v2/games) ---- */

/** A game on the Curated tab. */
export type CuratedGame = {
  id: string;
  name: string;
  url: string;
  /** Up to three genres from `CuratedGamesResponse.genres`. */
  genres: string[];
  multiplayer: boolean;
  /** Cover file name under the site's `/covers/`, or null. */
  cover: string | null;
};

/**
 * One page of curated games. Public: no account needed, and the extension sends
 * no session with it. Query: `genre`, `players` (`solo` | `multi`), `q` (name or
 * host contains), `cursor` (from `next_cursor`), `limit` (1 to `CURATED_MAX_PAGE_SIZE`).
 */
export type CuratedGamesResponse = {
  games: CuratedGame[];
  /** Pass back as `cursor` for the next page; null on the last page. */
  next_cursor: string | null;
  /** Games matching the filters, across all pages. */
  total: number;
  /** Every genre that can be filtered by, most games first. */
  genres: string[];
};

export const CURATED_PAGE_SIZE = 30;
export const CURATED_MAX_PAGE_SIZE = 60;
