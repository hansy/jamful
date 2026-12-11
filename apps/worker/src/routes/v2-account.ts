import {
  ACCESS_TOKEN_REFRESH_HEADER,
  type FriendRequestPolicy,
  type OkResponse,
  type XAuthorizeUrlResponse,
} from "@jamful/shared";
import { consumeEmailCode, hashEmail, issueEmailCode, normalizeEmail } from "../email";
import { isUniqueViolation } from "../db";
import { ApiError, clientIp, json, readJsonObject, requireString } from "../http";
import { enforceRateLimit } from "../rate-limit";
import type { Router } from "../router";
import { issueAccessToken, optionalUser, requireUser, sessionResponse } from "../session";
import {
  changeUsername,
  checkUsername,
  createUser,
  deleteUser,
  getUserByEmailHash,
  getUserById,
  toMe,
  touchLogin,
  updateFriendRequestPolicy,
} from "../users";
import { authorizeUrlFromRequest, exchangeXCode, resolveXUser } from "../x-account";

const OK: OkResponse = { ok: true };

export function registerAccountRoutes(router: Router): void {
  // ---- Sessions ------------------------------------------------------------

  router.post("/v2/auth/anonymous", async ({ request, env }) => {
    await enforceRateLimit(env, request, "anonymousPerIp", clientIp(request));
    const user = await createUser(env.JAMFUL_D1);
    return json(await sessionResponse(env, user));
  });

  // Returns `Me` plus a fresh 30-day token in the X-Jamful-Access-Token header.
  router.get("/v2/me", async ({ request, env }) => {
    const user = await requireUser(request, env);
    await touchLogin(env.JAMFUL_D1, user.id);
    return json(toMe(user), 200, {
      [ACCESS_TOKEN_REFRESH_HEADER]: await issueAccessToken(env, user.id),
      "Cache-Control": "no-store",
    });
  });

  router.patch("/v2/me/settings", async ({ request, env }) => {
    const user = await requireUser(request, env);
    const body = await readJsonObject(request);
    const policy = body.friend_requests;
    if (policy !== "anyone" && policy !== "invite_only") {
      throw new ApiError("invalid_request", "friend_requests must be \"anyone\" or \"invite_only\".");
    }
    await updateFriendRequestPolicy(env.JAMFUL_D1, user.id, policy as FriendRequestPolicy);
    const updated = await getUserById(env.JAMFUL_D1, user.id);
    if (!updated) throw new ApiError("unauthorized");
    return json(toMe(updated));
  });

  router.delete("/v2/me", async ({ request, env }) => {
    const user = await requireUser(request, env);
    const presence = env.USER_PRESENCE.get(env.USER_PRESENCE.idFromName(user.id));
    await presence.stop(user.id);
    await deleteUser(env.JAMFUL_D1, user);
    return json(OK);
  });

  // ---- X -------------------------------------------------------------------

  router.post("/v2/auth/x/authorize-url", async ({ request, env }) => {
    const response: XAuthorizeUrlResponse = {
      authorization_url: await authorizeUrlFromRequest(request, env),
    };
    return json(response);
  });

  router.post("/v2/auth/x/token", async ({ request, env }) => {
    await enforceRateLimit(env, request, "xTokenPerIp", clientIp(request));
    const hasAuthHeader = request.headers.has("Authorization");
    const caller = await optionalUser(request, env);
    if (hasAuthHeader && !caller) throw new ApiError("unauthorized");
    const xUser = await exchangeXCode(request, env);
    const user = await resolveXUser(env.JAMFUL_D1, xUser, caller);
    return json(await sessionResponse(env, user));
  });

  // ---- Email verification (signed in) ----------------------------------------

  router.post("/v2/me/email/start", async ({ request, env }) => {
    const user = await requireUser(request, env);
    const body = await readJsonObject(request);
    const email = normalizeEmail(body.email);
    const emailHash = await hashEmail(env, email);
    await enforceRateLimit(env, request, "emailSendPerIp", clientIp(request));
    await enforceRateLimit(env, request, "emailSendPerEmail", emailHash);
    const owner = await getUserByEmailHash(env.JAMFUL_D1, emailHash);
    if (owner && owner.id !== user.id) {
      throw new ApiError("email_in_use", "That email is already used by another Jamful account.");
    }
    await issueEmailCode(env, request, { purpose: "verify", email, emailHash, userId: user.id });
    return json(OK);
  });

  router.post("/v2/me/email/verify", async ({ request, env }) => {
    const user = await requireUser(request, env);
    const body = await readJsonObject(request);
    const email = normalizeEmail(body.email);
    const emailHash = await hashEmail(env, email);
    await enforceRateLimit(env, request, "emailVerifyPerIp", clientIp(request));
    await consumeEmailCode(env, { purpose: "verify", emailHash, userId: user.id, code: body.code });
    try {
      await env.JAMFUL_D1.prepare(`UPDATE users SET email_hash = ?, updated_at = ? WHERE id = ?`)
        .bind(emailHash, Date.now(), user.id)
        .run();
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new ApiError("email_in_use", "That email is already used by another Jamful account.");
      }
      throw error;
    }
    const updated = await getUserById(env.JAMFUL_D1, user.id);
    if (!updated) throw new ApiError("unauthorized");
    return json(toMe(updated));
  });

  // ---- Email recovery (signed out) -------------------------------------------

  router.post("/v2/auth/email/start", async ({ request, env }) => {
    const body = await readJsonObject(request);
    const email = normalizeEmail(body.email);
    const emailHash = await hashEmail(env, email);
    // Limits apply whether or not an account matches, so they reveal nothing.
    await enforceRateLimit(env, request, "emailSendPerIp", clientIp(request));
    await enforceRateLimit(env, request, "emailSendPerEmail", emailHash);
    const owner = await getUserByEmailHash(env.JAMFUL_D1, emailHash);
    if (owner) {
      await issueEmailCode(env, request, { purpose: "recover", email, emailHash, userId: owner.id });
    }
    return json(OK);
  });

  router.post("/v2/auth/email/verify", async ({ request, env }) => {
    const body = await readJsonObject(request);
    const email = normalizeEmail(body.email);
    const emailHash = await hashEmail(env, email);
    await enforceRateLimit(env, request, "emailVerifyPerIp", clientIp(request));
    const userId = await consumeEmailCode(env, { purpose: "recover", emailHash, code: body.code });
    const user = await getUserById(env.JAMFUL_D1, userId);
    if (!user || user.email_hash !== emailHash) {
      throw new ApiError("code_invalid", "That code isn't right. Request a new one.");
    }
    await touchLogin(env.JAMFUL_D1, user.id);
    return json(await sessionResponse(env, user));
  });

  // ---- Usernames -------------------------------------------------------------

  router.get("/v2/usernames/check", async ({ request, env, url }) => {
    const user = await requireUser(request, env);
    await enforceRateLimit(env, request, "usernameCheckPerUser", user.id);
    const name = url.searchParams.get("name") ?? "";
    if (name.length > 64) return json({ available: false, reason: "invalid" });
    return json(await checkUsername(env.JAMFUL_D1, user, name));
  });

  router.put("/v2/me/username", async ({ request, env }) => {
    const user = await requireUser(request, env);
    const body = await readJsonObject(request);
    const username = requireString(body, "username", 64);
    await enforceRateLimit(env, request, "usernameChangePerUser", user.id);
    const updated = await changeUsername(env.JAMFUL_D1, user, username);
    return json(toMe(updated));
  });
}
