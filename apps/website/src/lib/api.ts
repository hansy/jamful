/** The public routes of the Jamful API that the website reads. No session, no cookies. */
import { USERNAME_PATTERN, type ProfileResponse, type UserPreview } from "@jamful/shared";

import { API_BASE_URL } from "#/lib/site-config";

export type Loaded<T> =
  | { status: "ok"; data: T }
  /** No such person. */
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

/** Also what keeps a made-up path from being sent to the API. */
export const isPlausibleUsername = (name: string) => USERNAME_PATTERN.test(name.toLowerCase());

/** `after`: the `next` of the page before. */
export const fetchProfile = (username: string, signal?: AbortSignal, after?: string) =>
  get<ProfileResponse>(
    `/v2/people/${encodeURIComponent(username)}${after ? `?after=${encodeURIComponent(after)}` : ""}`,
    (body) => isUser(body.user) && typeof body.followers === "number" && Array.isArray(body.games),
    signal,
  );
