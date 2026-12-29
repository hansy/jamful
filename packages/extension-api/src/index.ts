/**
 * Typed client for the Jamful API.
 * Request and response types come from `@jamful/shared` (social.ts).
 */
import {
  ACCESS_TOKEN_REFRESH_HEADER,
  type AddFriendResponse,
  type ApiErrorCode,
  type DiscoverResponse,
  type FeedResponse,
  type FollowsResponse,
  type FriendCodeResponse,
  type FriendsResponse,
  type Me,
  type OAuthClaimRequest,
  type OAuthStartRequest,
  type OAuthStartResponse,
  type PresenceRequest,
  type PresenceStopRequest,
  type ProfileResponse,
  type RelationResponse,
  type RandomGame,
  type SavedGame,
  type SavedGamesResponse,
  type SessionResponse,
  type SetCuratedRequest,
  type SquadInviteRequest,
  type SquadReadyRequest,
  type SquadState,
  type UsageReportRequest,
  type UsernameCheckResponse,
  type UserPreview,
} from "@jamful/shared";
import { isDiscover, isFollows, isProfile, isRandomGames, isSavedGames, isSquadState } from "./shapes";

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
  onTokenRefreshed?: (token: string, old: string) => void | Promise<void>;
  /** Per-request timeout. Default 15 s. */
  timeoutMs?: number;
  fetch?: typeof fetch;
};

function page(after?: string, words?: string): string {
  const query = new URLSearchParams({ ...(after ? { after } : {}), ...(words ? { q: words } : {}) }).toString();
  return query && `?${query}`;
}

/** An answer that is not what the server promised counts as the server failing. */
function checked<T>(data: unknown, ok: (data: unknown) => data is T): T {
  if (!ok(data)) throw new JamfulApiError(502, "internal_error", "Unexpected answer from the server.");
  return data;
}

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
      await this.opts.onTokenRefreshed?.(refreshed, token);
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

  /** `POST /auth/anonymous`: an account without signing up. */
  createAnonymousAccount(): Promise<SessionResponse> {
    return this.request("/auth/anonymous", { method: "POST", auth: "none" });
  }

  /** `GET /me`. May carry a refreshed token header. */
  getMe(): Promise<Me> {
    return this.request("/me");
  }

  /** `DELETE /me`: delete the account and everything attached to it. */
  async deleteAccount(): Promise<void> {
    await this.request("/me", { method: "DELETE" });
  }

  /** `PUT /me/avatar`, with a string from `packAvatar`. */
  setAvatar(avatar: string): Promise<Me> {
    return this.request("/me/avatar", { method: "PUT", body: { avatar } });
  }

  /** `PUT /me/hidden`. Friends stop seeing them play at once. */
  setHidden(hidden: boolean): Promise<Me> {
    return this.request("/me/hidden", { method: "PUT", body: { hidden } });
  }

  // ---- Email -------------------------------------------------------------

  /** `POST /auth/email/start`: always sends a code, whether or not the email has an account. */
  async startEmailSignIn(email: string): Promise<void> {
    await this.request("/auth/email/start", { method: "POST", body: { email }, auth: "none" });
  }

  /** `POST /auth/email/verify`: the email's account. If it had none, the anonymous one here becomes it, or one is created. */
  verifyEmailSignIn(email: string, code: string): Promise<SessionResponse> {
    return this.request("/auth/email/verify", { method: "POST", body: { email, code }, auth: "optional" });
  }

  // ---- Google, X and Bluesky ----------------------------------------------

  /** `POST /auth/oauth/start`. Signed in, it adds that way of signing in to the account. */
  startOAuth(body: OAuthStartRequest): Promise<OAuthStartResponse> {
    return this.request("/auth/oauth/start", { method: "POST", body, auth: "optional" });
  }

  /** `POST /auth/oauth/claim`. Works once. `withAccount`: it is about the account here, rather than a new session. */
  claimOAuth(body: OAuthClaimRequest, withAccount: boolean): Promise<SessionResponse> {
    return this.request("/auth/oauth/claim", { method: "POST", body, auth: withAccount ? "required" : "none" });
  }

  /** `DELETE /me/bluesky`. */
  disconnectBluesky(): Promise<Me> {
    return this.request("/me/bluesky", { method: "DELETE" });
  }

  // ---- Usernames ---------------------------------------------------------

  /** `GET /usernames/check?name=`. */
  checkUsername(name: string): Promise<UsernameCheckResponse> {
    return this.request("/usernames/check", { query: { name } });
  }

  /** `PUT /me/username`. */
  setUsername(username: string): Promise<Me> {
    return this.request("/me/username", { method: "PUT", body: { username } });
  }

  // ---- Friends -----------------------------------------------------------

  /** `GET /friends`. `words`: only those with this in their username. */
  getFriends(after?: string, words?: string): Promise<FriendsResponse> {
    return this.request(`/friends${page(after, words)}`);
  }

  /** `GET /friend-code`: your own. */
  getFriendCode(): Promise<FriendCodeResponse> {
    return this.request("/friend-code");
  }

  /** `POST /friends`, with someone else's code. */
  addFriend(code: string): Promise<AddFriendResponse> {
    return this.request("/friends", { method: "POST", body: { code } });
  }

  /** `DELETE /friends/:userId`: unfriend. */
  async removeFriend(userId: string): Promise<void> {
    await this.request(`/friends/${encodeURIComponent(userId)}`, { method: "DELETE" });
  }

  // ---- Following and profiles ---------------------------------------------

  /** `GET /following`. `words`: only those with this in their username. */
  async getFollowing(after?: string, words?: string): Promise<FollowsResponse> {
    return checked(await this.request(`/following${page(after, words)}`), isFollows);
  }

  /** `POST /following`. Returns the person followed. */
  follow(username: string): Promise<UserPreview> {
    return this.request("/following", { method: "POST", body: { username } });
  }

  /** `DELETE /following/:userId`. */
  async unfollow(userId: string): Promise<void> {
    await this.request(`/following/${encodeURIComponent(userId)}`, { method: "DELETE" });
  }

  /** `GET /people/:username` (public). */
  async getProfile(username: string): Promise<ProfileResponse> {
    return checked(await this.request(`/people/${encodeURIComponent(username)}`, { auth: "none" }), isProfile);
  }

  /** `GET /people/:username/relation`. */
  getRelation(username: string): Promise<RelationResponse> {
    return this.request(`/people/${encodeURIComponent(username)}/relation`);
  }

  // ---- Saved games ---------------------------------------------------------

  /** `GET /saved`. Rejects unless every game in the answer is whole: what is missing from it gets removed. */
  async getSaved(): Promise<SavedGamesResponse> {
    return checked(await this.request("/saved"), isSavedGames);
  }

  /** `POST /saved`: at most `SAVED_MAX_BATCH`. */
  async saveGames(games: SavedGame[]): Promise<void> {
    await this.request("/saved", { method: "POST", body: { games } });
  }

  /** `POST /saved/remove`: at most `SAVED_MAX_BATCH`. */
  async removeSavedGames(urls: string[]): Promise<void> {
    await this.request("/saved/remove", { method: "POST", body: { urls } });
  }

  /** `PUT /saved/curated`. */
  async setCurated(body: SetCuratedRequest): Promise<void> {
    await this.request("/saved/curated", { method: "PUT", body });
  }

  /** `GET /random`. The same for everyone, so it doesn't say who is asking. */
  async getRandomGames(): Promise<RandomGame[]> {
    return checked(await this.request("/random", { auth: "none" }), isRandomGames).games;
  }

  /** `GET /discover`. */
  async getDiscover(): Promise<DiscoverResponse> {
    return checked(await this.request("/discover"), isDiscover);
  }

  // ---- Squads --------------------------------------------------------------

  private async squad(action: string, body: object): Promise<SquadState> {
    return checked(await this.request(`/squad/${action}`, { method: "POST", body }), isSquadState);
  }

  /** `present`: the squad's game is open in a tab, or there is none yet. */
  syncSquad(present: boolean): Promise<SquadState> {
    return this.squad("sync", { present });
  }

  inviteToSquad(body: SquadInviteRequest): Promise<SquadState> {
    return this.squad("invite", body);
  }

  joinSquad(squadId: string): Promise<SquadState> {
    return this.squad("join", { squad_id: squadId });
  }

  declineSquad(squadId: string): Promise<SquadState> {
    return this.squad("decline", { squad_id: squadId });
  }

  leaveSquad(): Promise<SquadState> {
    return this.squad("leave", {});
  }

  setSquadReady(body: SquadReadyRequest): Promise<SquadState> {
    return this.squad("ready", body);
  }

  // ---- Presence and feed ---------------------------------------------------

  /** `POST /presence`: start or renew a visit to a game. */
  async arrive(body: PresenceRequest): Promise<void> {
    await this.request("/presence", { method: "POST", body });
  }

  /** `POST /presence/stop`: end a visit. */
  async leave(body: PresenceStopRequest): Promise<void> {
    await this.request("/presence/stop", { method: "POST", body });
  }

  /** `GET /feed`: friends playing now. */
  getFeed(): Promise<FeedResponse> {
    return this.request("/feed");
  }

  // ---- Usage --------------------------------------------------------------

  /**
   * `POST /usage`: one anonymous daily usage report. `auth: "none"` means the
   * token is never read, so no `Authorization` header can be attached.
   */
  async sendUsageReport(report: UsageReportRequest): Promise<void> {
    await this.request("/usage", { method: "POST", body: report, auth: "none" });
  }
}
