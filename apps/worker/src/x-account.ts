import {
  buildXAuthorizationUrl,
  exchangeXAuthorizationCode,
  fetchXMe,
  isAllowedExtensionRedirectUri,
  type XUser,
} from "./auth-x";
import { isUniqueViolation } from "./db";
import { ApiError, readJsonObject, requireString, requireVar, optionalVar } from "./http";
import { logWorkerError, signInFailedMessage } from "./public-errors";
import { createUser, getUserById, getUserByXId, type UserRow } from "./users";

export async function authorizeUrlFromRequest(request: Request, env: Env): Promise<string> {
  const clientId = requireVar(env, "X_CLIENT_ID");
  const body = await readJsonObject(request);
  const codeChallenge = requireString(body, "code_challenge", 256);
  const state = requireString(body, "state", 512);
  const redirectUri = requireString(body, "redirect_uri", 1024);
  if (!isAllowedExtensionRedirectUri(redirectUri)) {
    throw new ApiError("invalid_request", "redirect_uri must be the extension redirect URL (https://<id>.chromiumapp.org/ or https://<id>.extensions.allizom.org/).");
  }
  return buildXAuthorizationUrl({ clientId, redirectUri, state, codeChallenge });
}

/**
 * Exchanges the PKCE code and reads `/2/users/me`. The X access token is used
 * for that one call and then discarded. No refresh token is requested or stored.
 */
export async function exchangeXCode(request: Request, env: Env): Promise<XUser> {
  const clientId = requireVar(env, "X_CLIENT_ID");
  const clientSecret = optionalVar(env, "X_CLIENT_SECRET");
  const body = await readJsonObject(request);
  const code = requireString(body, "code", 2048);
  const codeVerifier = requireString(body, "code_verifier", 256);
  const redirectUri = requireString(body, "redirect_uri", 1024);
  if (!isAllowedExtensionRedirectUri(redirectUri)) {
    throw new ApiError("invalid_request", "redirect_uri must be the extension redirect URL (https://<id>.chromiumapp.org/ or https://<id>.extensions.allizom.org/).");
  }
  try {
    const tokens = await exchangeXAuthorizationCode(clientId, clientSecret, {
      code,
      codeVerifier,
      redirectUri,
    });
    const { user } = await fetchXMe(tokens.access_token);
    return user;
  } catch (error) {
    logWorkerError("x auth token exchange failed", error);
    throw new ApiError("x_auth_failed", signInFailedMessage());
  }
}

/** Refreshes the X handle (and avatar, if the user has none) on an X-linked user. */
async function refreshXProfile(db: D1Database, user: UserRow, xUser: XUser): Promise<UserRow> {
  const now = Date.now();
  await db
    .prepare(
      `UPDATE users
      SET x_username = ?, avatar_url = COALESCE(NULLIF(avatar_url, ''), ?), last_login_at = ?, updated_at = ?
      WHERE id = ?`,
    )
    .bind(xUser.username, xUser.profile_image_url || null, now, now, user.id)
    .run();
  return (await getUserById(db, user.id)) ?? user;
}

/**
 * X sign-in rules:
 * 1. X already linked to user U: return U (sign-in and recovery).
 * 2. Else, caller authenticated: link X to the caller.
 * 3. Else: create a user linked to X with a generated username.
 */
export async function resolveXUser(
  db: D1Database,
  xUser: XUser,
  caller: UserRow | null,
): Promise<UserRow> {
  const linked = await getUserByXId(db, xUser.id);
  if (linked) return refreshXProfile(db, linked, xUser);

  if (caller) {
    try {
      await db
        .prepare(`UPDATE users SET x_user_id = ?, updated_at = ? WHERE id = ?`)
        .bind(xUser.id, Date.now(), caller.id)
        .run();
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiError("x_account_in_use", "That X account is already linked to another Jamful account.");
      }
      throw error;
    }
    return refreshXProfile(db, caller, xUser);
  }

  try {
    return await createUser(db, {
      xUserId: xUser.id,
      xUsername: xUser.username,
      avatarUrl: xUser.profile_image_url || null,
    });
  } catch (error) {
    if (error instanceof ApiError && error.code === "x_account_in_use") {
      // Lost a race with a parallel sign-in for the same X account.
      const winner = await getUserByXId(db, xUser.id);
      if (winner) return winner;
    }
    throw error;
  }
}
