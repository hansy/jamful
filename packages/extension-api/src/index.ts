/**
 * Typed client for the Jamful `/v2` API (docs/SOCIAL_V2_SPEC.md section 3).
 * Request and response types come from `@jamful/shared` (social.ts).
 */
import {
  ACCESS_TOKEN_REFRESH_HEADER,
  type AcceptInviteResponse,
  type ApiErrorCode,
  type BlocksResponse,
  type FeedResponse,
  type FriendRequestPolicy,
  type FriendsResponse,
  type InvitePreviewResponse,
  type InviteResponse,
  type Me,
  type PresenceHeartbeatRequest,
  type SendFeedbackRequest,
  type SendFriendRequestResponse,
  type SessionResponse,
  type UsageReportRequest,
  type UsernameCheckResponse,
  type XAuthorizeUrlRequest,
  type XAuthorizeUrlResponse,
  type XTokenRequest,
} from "@jamful/shared";

export type {
  XAuthorizeUrlRequest,
  XAuthorizeUrlResponse,
  XTokenRequest,
} from "@jamful/shared";

/** Error thrown for any non-2xx response. `code` is the `ApiErrorCode` when the server sent one. */
export class JamfulApiError extends Error {
  readonly status: number;
  readonly code: ApiErrorCode | (string & {}) | null;

  constructor(status: number, code: string | null, message: string) {
    super(message);
    this.name = "JamfulApiError";
    this.status = status;
    this.code = code;
  }
}

export function isJamfulApiError(error: unknown, code?: ApiErrorCode): error is JamfulApiError {
  return error instanceof JamfulApiError && (code === undefined || error.code === code);
}

export type JamfulApiClientOptions = {
  /** API origin, e.g. `https://api.jamful.social`. */
  baseUrl: string;
  /** Returns the stored access token, or null when there is no account. */
  getToken: () => string | null | Promise<string | null>;
  /**
   * Called when an authenticated request (one that sent a token) gets HTTP 401.
   * The extension clears the session here.
   */
  onUnauthorized?: (token: string) => void | Promise<void>;
  /** Called when a response carries a refreshed token in `X-Jamful-Access-Token`. */
  onTokenRefreshed?: (token: string) => void | Promise<void>;
  /** Per-request timeout. Default 15 s. */
  timeoutMs?: number;
  fetch?: typeof fetch;
};

type AuthMode = "required" | "optional" | "none";

type RequestOptions = {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  auth?: AuthMode;
  query?: Record<string, string>;
};

export class JamfulApiClient {
  private readonly baseUrl: string;
  private readonly opts: JamfulApiClientOptions;

  constructor(opts: JamfulApiClientOptions) {
    this.opts = opts;
    this.baseUrl = opts.baseUrl.replace(/\/+$/, "");
  }

  private async request<T>(path: string, options: RequestOptions = {}): Promise<T> {
    const { method = "GET", body, auth = "required", query } = options;
    const headers = new Headers({ Accept: "application/json" });
    let token: string | null = null;
    if (auth !== "none") {
      token = (await this.opts.getToken()) || null;
      if (!token && auth === "required") {
        throw new JamfulApiError(401, "unauthorized", "No Jamful account on this browser yet.");
      }
      if (token) headers.set("Authorization", `Bearer ${token}`);
    }
    if (body !== undefined) headers.set("Content-Type", "application/json");
    const qs = query ? `?${new URLSearchParams(query).toString()}` : "";
    const doFetch = this.opts.fetch ?? fetch;
    const res = await doFetch(`${this.baseUrl}${path}${qs}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(this.opts.timeoutMs ?? 15_000),
      credentials: "omit",
      cache: "no-store",
    });

    const refreshed = res.headers.get(ACCESS_TOKEN_REFRESH_HEADER);
    if (refreshed && token && refreshed !== token && res.ok) {
      await this.opts.onTokenRefreshed?.(refreshed);
    }

    const text = await res.text();
    let data: unknown = undefined;
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        data = text;
      }
    }

    if (!res.ok) {
      const payload =
        data && typeof data === "object" && !Array.isArray(data) ? (data as Record<string, unknown>) : null;
      const code = typeof payload?.error === "string" ? payload.error : null;
      const message =
        typeof payload?.message === "string"
          ? payload.message
          : typeof data === "string" && data.trim()
            ? data
            : res.statusText || `Request failed (${res.status})`;
      if (res.status === 401 && token) {
        await this.opts.onUnauthorized?.(token);
      }
      throw new JamfulApiError(res.status, code, message);
    }
    return data as T;
  }

  // ---- Sessions ----------------------------------------------------------

  /** `POST /v2/auth/anonymous`: create an account with a generated username. */
  createAnonymousSession(): Promise<SessionResponse> {
    return this.request("/v2/auth/anonymous", { method: "POST", auth: "none" });
  }

  /** `GET /v2/me`. May carry a refreshed token header. */
  getMe(): Promise<Me> {
    return this.request("/v2/me");
  }

  /** `PATCH /v2/me/settings`. */
  updateSettings(body: { friend_requests: FriendRequestPolicy }): Promise<Me> {
    return this.request("/v2/me/settings", { method: "PATCH", body });
  }

  /** `DELETE /v2/me`: delete the account and everything attached to it. */
  async deleteAccount(): Promise<void> {
    await this.request("/v2/me", { method: "DELETE" });
  }

  /** `POST /v2/auth/x/authorize-url`. */
  getXAuthorizationUrl(body: XAuthorizeUrlRequest): Promise<XAuthorizeUrlResponse> {
    return this.request("/v2/auth/x/authorize-url", { method: "POST", body, auth: "none" });
  }

  /**
   * `POST /v2/auth/x/token`. With `link: true` the current token is sent, so X is
   * linked to the current account (or the session of the account already linked
   * to that X user is returned). Without it, this is sign-in / recovery.
   */
  exchangeXToken(body: XTokenRequest, opts: { link: boolean }): Promise<SessionResponse> {
    return this.request("/v2/auth/x/token", {
      method: "POST",
      body,
      auth: opts.link ? "optional" : "none",
    });
  }

  // ---- Email -------------------------------------------------------------

  /** `POST /v2/me/email/start`: send a code to verify an email for the current account. */
  async startEmailVerification(email: string): Promise<void> {
    await this.request("/v2/me/email/start", { method: "POST", body: { email } });
  }

  /** `POST /v2/me/email/verify`. */
  verifyEmail(email: string, code: string): Promise<Me> {
    return this.request("/v2/me/email/verify", { method: "POST", body: { email, code } });
  }

  /** `POST /v2/auth/email/start`: recovery. Always succeeds; a code is sent only if an account matches. */
  async startEmailRecovery(email: string): Promise<void> {
    await this.request("/v2/auth/email/start", { method: "POST", body: { email }, auth: "none" });
  }

  /** `POST /v2/auth/email/verify`: recovery. Returns the session of the matching account. */
  verifyEmailRecovery(email: string, code: string): Promise<SessionResponse> {
    return this.request("/v2/auth/email/verify", { method: "POST", body: { email, code }, auth: "none" });
  }

  // ---- Usernames ---------------------------------------------------------

  /** `GET /v2/usernames/check?name=`. */
  checkUsername(name: string): Promise<UsernameCheckResponse> {
    return this.request("/v2/usernames/check", { query: { name } });
  }

  /** `PUT /v2/me/username`. */
  setUsername(username: string): Promise<Me> {
    return this.request("/v2/me/username", { method: "PUT", body: { username } });
  }

  // ---- Friends -----------------------------------------------------------

  /** `GET /v2/friends`. */
  getFriends(): Promise<FriendsResponse> {
    return this.request("/v2/friends");
  }

  /** `POST /v2/friends/requests`. */
  sendFriendRequest(username: string): Promise<SendFriendRequestResponse> {
    return this.request("/v2/friends/requests", { method: "POST", body: { username } });
  }

  /** `POST /v2/friends/requests/:userId/accept`. */
  async acceptFriendRequest(userId: string): Promise<void> {
    await this.request(`/v2/friends/requests/${encodeURIComponent(userId)}/accept`, { method: "POST" });
  }

  /** `POST /v2/friends/requests/:userId/decline`. */
  async declineFriendRequest(userId: string): Promise<void> {
    await this.request(`/v2/friends/requests/${encodeURIComponent(userId)}/decline`, { method: "POST" });
  }

  /** `DELETE /v2/friends/requests/:userId`: cancel an outgoing request. */
  async cancelFriendRequest(userId: string): Promise<void> {
    await this.request(`/v2/friends/requests/${encodeURIComponent(userId)}`, { method: "DELETE" });
  }

  /** `DELETE /v2/friends/:userId`: unfriend. */
  async removeFriend(userId: string): Promise<void> {
    await this.request(`/v2/friends/${encodeURIComponent(userId)}`, { method: "DELETE" });
  }

  // ---- Blocks ------------------------------------------------------------

  /** `GET /v2/blocks`. */
  getBlocks(): Promise<BlocksResponse> {
    return this.request("/v2/blocks");
  }

  /** `POST /v2/blocks`. Also removes friendship and pending requests both ways. */
  async blockUser(userId: string): Promise<void> {
    await this.request("/v2/blocks", { method: "POST", body: { user_id: userId } });
  }

  /** `DELETE /v2/blocks/:userId`. */
  async unblockUser(userId: string): Promise<void> {
    await this.request(`/v2/blocks/${encodeURIComponent(userId)}`, { method: "DELETE" });
  }

  // ---- Invites -----------------------------------------------------------

  /** `GET /v2/invites/mine`: creates a link if none is live. */
  getMyInvite(): Promise<InviteResponse> {
    return this.request("/v2/invites/mine");
  }

  /** `POST /v2/invites/reset`. */
  resetInvite(): Promise<InviteResponse> {
    return this.request("/v2/invites/reset", { method: "POST" });
  }

  /** `GET /v2/invites/:code` (public). */
  getInvitePreview(code: string): Promise<InvitePreviewResponse> {
    return this.request(`/v2/invites/${encodeURIComponent(code)}`, { auth: "none" });
  }

  /** `POST /v2/invites/:code/accept`. */
  acceptInvite(code: string): Promise<AcceptInviteResponse> {
    return this.request(`/v2/invites/${encodeURIComponent(code)}/accept`, { method: "POST" });
  }

  // ---- Presence and feed -------------------------------------------------

  /** `POST /v2/presence/heartbeat`. */
  async heartbeat(body: PresenceHeartbeatRequest): Promise<void> {
    await this.request("/v2/presence/heartbeat", { method: "POST", body });
  }

  /** `POST /v2/presence/stop`. */
  async stopPresence(): Promise<void> {
    await this.request("/v2/presence/stop", { method: "POST" });
  }

  // ---- Feedback ------------------------------------------------------------

  /** `POST /v2/feedback`: private feedback about a game, for its developer. Returns `OkResponse`. */
  async sendFeedback(body: SendFeedbackRequest): Promise<void> {
    await this.request("/v2/feedback", { method: "POST", body });
  }

  /** `GET /v2/feed`: friends playing now plus the pending request count. */
  getFeed(): Promise<FeedResponse> {
    return this.request("/v2/feed");
  }

  // ---- Usage --------------------------------------------------------------

  /**
   * `POST /v2/usage`: one anonymous daily usage report. `auth: "none"` means the
   * token is never read, so no `Authorization` header can be attached.
   */
  async sendUsageReport(report: UsageReportRequest): Promise<void> {
    await this.request("/v2/usage", { method: "POST", body: report, auth: "none" });
  }
}
