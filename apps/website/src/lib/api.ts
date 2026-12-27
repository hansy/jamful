/** The public routes of the Jamful API that the website reads. No session, no cookies. */
import { readFriendCode, type FriendCodeOwnerResponse, type ProfileResponse, type UserPreview } from "@jamful/shared";

import { API_BASE_URL } from "#/lib/site-config";

export type Loaded<T> =
  | { status: "ok"; data: T }
  /** No such person, or nobody has that code. */
  | { status: "not_found" }
  /** Unreachable, rate limited, or an answer we can't read. */
  | { status: "error" };

/** Never throws. `no-store`, so a follow is not undone by an old copy on reload. */
async function get<T>(path: string, valid: (body: any) => boolean, signal?: AbortSignal): Promise<Loaded<T>> {
  try {
    const response = await fetch(`${API_BASE_URL}${path}`, {
      headers: { Accept: "application/json" },
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: AbortSignal.any([AbortSignal.timeout(15_000), ...(signal ? [signal] : [])]),
    });
    if (response.status === 404) return { status: "not_found" };
    const body = response.ok ? await response.json() : null;
    return body && valid(body) ? { status: "ok", data: body as T } : { status: "error" };
  } catch {
    return { status: "error" };
  }
}

const isUser = (user: Partial<UserPreview> | undefined) => typeof user?.id === "string" && !!user.username;

/** Also what keeps a made-up path from being sent to the API. Generated names have hyphens. */
export const isPlausibleUsername = (name: string) =>
  /^(?:[a-z0-9_]{3,20}|[a-z]+-[a-z]+-\d{3,4})$/i.test(name);

export const isPlausibleFriendCode = (code: string) => readFriendCode(code) !== null;

export const fetchProfile = (username: string, signal?: AbortSignal) =>
  get<ProfileResponse>(
    `/v2/people/${encodeURIComponent(username)}`,
    (body) => isUser(body.user) && typeof body.followers === "number" && Array.isArray(body.games),
    signal,
  );

export const fetchCodeOwner = (code: string, signal?: AbortSignal) =>
  get<FriendCodeOwnerResponse>(`/v2/friend-code/${encodeURIComponent(code)}`, (body) => isUser(body.owner), signal);
