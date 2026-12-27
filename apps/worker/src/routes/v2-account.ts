import {
  ACCESS_TOKEN_REFRESH_HEADER,
  AVATAR_MAX_LENGTH,
  type OkResponse,
  type XAuthorizeUrlResponse,
} from "@jamful/shared";
import { deleteAccountsSoon, syncSoon } from "../atproto/sync";
import { wake } from "../atproto/changes";
import { consumeEmailCode, hashEmail, issueEmailCode, normalizeEmail } from "../email";
import { ApiError, clientIp, json, readJsonObject, requireString } from "../http";
import { enforceRateLimit } from "../rate-limit";
import type { Router } from "../router";
import { issueAccessToken, requireUser, sessionResponse } from "../session";
import { settleSquad, squadOf } from "../squads";
import {
  changeUsername,
  checkUsername,
  deleteUser,
  findOrCreateByEmail,
  getUserById,
  setAvatar,
  toMe,
  touchLogin,
} from "../users";
import { authorizeUrlFromRequest, exchangeXCode, resolveXUser } from "../x-account";

const OK: OkResponse = { ok: true };

export function registerAccountRoutes(router: Router): void {
  // ---- Sessions ------------------------------------------------------------

  // Returns `Me` plus a fresh 30-day token in the X-Jamful-Access-Token header.
  router.get("/v2/me", async ({ request, env }) => {
    const user = await requireUser(request, env);
    await touchLogin(env.JAMFUL_D1, user.id);
    return json(toMe(user), 200, {
      [ACCESS_TOKEN_REFRESH_HEADER]: await issueAccessToken(env, user.id),
      "Cache-Control": "no-store",
    });
  });

  router.put("/v2/me/avatar", async ({ request, env }) => {
    const user = await requireUser(request, env);
    const avatar = requireString(await readJsonObject(request), "avatar", AVATAR_MAX_LENGTH);
    await enforceRateLimit(env, request, "avatarPerUser", user.id);
    return json(toMe(await setAvatar(env.JAMFUL_D1, user.id, avatar)));
  });

  router.delete("/v2/me", async (c) => {
    const { request, env } = c;
    const user = await requireUser(request, env);
    const squadId = await squadOf(env.JAMFUL_D1, user.id);
    await deleteUser(env.JAMFUL_D1, user);
    deleteAccountsSoon(c);
    // Their place is free now, which can leave one person, or everyone else ready.
    if (squadId) await settleSquad(env.JAMFUL_D1, squadId);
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
    const xUser = await exchangeXCode(request, env);
    const user = await resolveXUser(env.JAMFUL_D1, xUser);
    return json(await sessionResponse(env, user));
  });

  // ---- Email sign-in and sign-up ---------------------------------------------

  // One step for both: a code goes to any address, so nothing here or in the
  // response shows whether an account already uses it.
  router.post("/v2/auth/email/start", async ({ request, env }) => {
    const body = await readJsonObject(request);
    const email = normalizeEmail(body.email);
    const emailHash = await hashEmail(env, email);
    await enforceRateLimit(env, request, "emailSendPerIp", clientIp(request));
    await enforceRateLimit(env, request, "emailSendPerEmail", emailHash);
    await issueEmailCode(env, request, { email, emailHash });
    return json(OK);
  });

  router.post("/v2/auth/email/verify", async ({ request, env }) => {
    const body = await readJsonObject(request);
    const email = normalizeEmail(body.email);
    const emailHash = await hashEmail(env, email);
    await enforceRateLimit(env, request, "emailVerifyPerIp", clientIp(request));
    await consumeEmailCode(env, { emailHash, code: body.code });
    const user = await findOrCreateByEmail(env.JAMFUL_D1, emailHash);
    await touchLogin(env.JAMFUL_D1, user.id);
    await wake(env.JAMFUL_D1, user.id).run();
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

  router.put("/v2/me/username", async (c) => {
    const { request, env } = c;
    const user = await requireUser(request, env);
    const body = await readJsonObject(request);
    const username = requireString(body, "username", 64);
    await enforceRateLimit(env, request, "usernameChangePerUser", user.id);
    const updated = await changeUsername(env.JAMFUL_D1, user, username);
    syncSoon(c, user.id);
    return json(toMe(updated));
  });
}
