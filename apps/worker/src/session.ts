import type { SessionResponse } from "@jamful/shared";
import { ACCESS_TOKEN_TTL_SEC, ANONYMOUS_TOKEN_TTL_SEC, signAccessToken, verifyAccessToken } from "./auth-jwt";
import { ApiError, requireVar } from "./http";
import type { JWTPayload } from "./types";
import { getUserById, isAnonymous, toMe, type UserRow } from "./users";

export function bearerToken(request: Request): string | null {
  const header = request.headers.get("Authorization");
  if (!header?.startsWith("Bearer ")) return null;
  return header.slice(7).trim() || null;
}

/** Verifies the JWT only (no DB lookup). */
async function verifyRequestToken(request: Request, env: Env): Promise<JWTPayload | null> {
  const token = bearerToken(request);
  if (!token) return null;
  return verifyAccessToken(token, requireVar(env, "JWT_SECRET"));
}

/** Resolves whose token it is, or null when there is no valid one. */
export async function optionalUser(request: Request, env: Env): Promise<UserRow | null> {
  const payload = await verifyRequestToken(request, env);
  if (!payload) return null;
  const user = await getUserById(env.JAMFUL_D1, payload.sub);
  // The two-year token of before signing up is no way into the account it became.
  return user && payload.anonymous && !isAnonymous(user) ? null : user;
}

/** Resolves the signed-in user or throws `unauthorized`. Deleted users are rejected. */
export async function requireUser(request: Request, env: Env): Promise<UserRow> {
  const user = await optionalUser(request, env);
  if (!user) throw new ApiError("unauthorized");
  return user;
}

/** The caller, when they have a Jamful account. */
export async function requireSignedUp(request: Request, env: Env): Promise<UserRow> {
  const user = await requireUser(request, env);
  if (isAnonymous(user)) throw new ApiError("invalid_request", "Create a Jamful account first.");
  return user;
}

/** The caller, or null when no token was sent. A token that no longer works is an error. */
export async function callerOf(request: Request, env: Env): Promise<UserRow | null> {
  const caller = await optionalUser(request, env);
  if (!caller && request.headers.has("Authorization")) throw new ApiError("unauthorized");
  return caller;
}

export async function issueAccessToken(env: Env, user: UserRow): Promise<string> {
  const anonymous = isAnonymous(user);
  const ttl = anonymous ? ANONYMOUS_TOKEN_TTL_SEC : ACCESS_TOKEN_TTL_SEC;
  return signAccessToken({ sub: user.id, anonymous }, requireVar(env, "JWT_SECRET"), ttl);
}

export async function sessionResponse(env: Env, user: UserRow, created: boolean): Promise<SessionResponse> {
  return {
    access_token: await issueAccessToken(env, user),
    token_type: "Bearer",
    user: toMe(user),
    created,
  };
}
