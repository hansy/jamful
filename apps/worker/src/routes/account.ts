import {
  ACCESS_TOKEN_REFRESH_HEADER,
  AVATAR_MAX_LENGTH,
  type OkResponse,
} from "@jamful/shared";
import { deleteAccountsSoon, syncSoon } from "../atproto/sync";
import { consumeEmailCode, issueEmailCode, normalizeEmail } from "../email";
import { ApiError, clientIp, json, readJsonObject, requireString } from "../http";
import { enforceRateLimit, limitIp } from "../rate-limit";
import type { Router } from "../router";
import { callerOf, issueAccessToken, requireSignedUp, requireUser, sessionResponse } from "../session";
import { signedIn } from "../sign-in";
import { settleSquad, squadOf } from "../squads";
import {
  changeUsername,
  checkUsername,
  createUser,
  deleteUser,
  findOrCreateByEmail,
  setAvatar,
  isAnonymous,
  setHidden,
  toMe,
  touchLogin,
} from "../users";

const OK: OkResponse = { ok: true };

export function registerAccountRoutes(router: Router): void {
  // ---- Sessions ------------------------------------------------------------

  // Asked for the first time someone needs the server. Nobody signs up for it.
  router.post("/auth/anonymous", async ({ request, env }) => {
    await readJsonObject(request); // empty, but it keeps other sites from making accounts through their visitors
    await enforceRateLimit(env, request, "anonymousPerIp", clientIp(request));
    return json(await sessionResponse(env, await createUser(env.JAMFUL_D1, null), false));
  });

  // Returns `Me` plus a fresh token in the X-Jamful-Access-Token header.
  router.get("/me", async ({ request, env }) => {
    const user = await requireUser(request, env);
    await touchLogin(env.JAMFUL_D1, user.id);
    return json(toMe(user), 200, {
      [ACCESS_TOKEN_REFRESH_HEADER]: await issueAccessToken(env, user),
      "Cache-Control": "no-store",
    });
  });

  router.put("/me/avatar", async ({ request, env }) => {
    const user = await requireUser(request, env);
    const avatar = requireString(await readJsonObject(request), "avatar", AVATAR_MAX_LENGTH);
    await enforceRateLimit(env, request, "avatarPerUser", user.id);
    return json(toMe(await setAvatar(env.JAMFUL_D1, user.id, avatar)));
  });

  router.put("/me/hidden", async ({ request, env }) => {
    await limitIp(env, request);
    const user = await requireUser(request, env);
    const { hidden } = await readJsonObject(request);
    if (typeof hidden !== "boolean") throw new ApiError("invalid_request", "hidden must be true or false.");
    return json(toMe(await setHidden(env.JAMFUL_D1, user, hidden)));
  });

  router.delete("/me", async (c) => {
    const { request, env } = c;
    const user = await requireUser(request, env);
    const squadId = await squadOf(env.JAMFUL_D1, user.id);
    await deleteUser(env.JAMFUL_D1, user);
    deleteAccountsSoon(c);
    // Their place is free now, which can leave one person, or everyone else ready.
    if (squadId) await settleSquad(env.JAMFUL_D1, squadId);
    return json(OK);
  });

  // ---- Email sign-in and sign-up ---------------------------------------------

  // One step for both: a code goes to any address, so nothing here or in the
  // response shows whether an account already uses it.
  router.post("/auth/email/start", async ({ request, env }) => {
    const body = await readJsonObject(request);
    const email = normalizeEmail(body.email);
    await enforceRateLimit(env, request, "emailSendPerIp", clientIp(request));
    await enforceRateLimit(env, request, "emailSendPerEmail", email);
    await enforceRateLimit(env, request, "emailSendTotal", "all");
    await issueEmailCode(env, request, email);
    return json(OK);
  });

  router.post("/auth/email/verify", async ({ request, env }) => {
    const startedAt = Date.now();
    const caller = await callerOf(request, env);
    const body = await readJsonObject(request);
    const email = normalizeEmail(body.email);
    await enforceRateLimit(env, request, "emailVerifyPerIp", clientIp(request));
    await enforceRateLimit(env, request, "emailVerifyPerEmail", email);
    await consumeEmailCode(env, { email, code: body.code });
    const user = await findOrCreateByEmail(env.JAMFUL_D1, email, caller && isAnonymous(caller) ? caller : null);
    return json(await signedIn(env, user, caller, startedAt));
  });

  // ---- Usernames -------------------------------------------------------------

  router.get("/usernames/check", async ({ request, env, url }) => {
    const user = await requireSignedUp(request, env);
    await enforceRateLimit(env, request, "usernameCheckPerUser", user.id);
    const name = url.searchParams.get("name") ?? "";
    if (name.length > 64) return json({ available: false, reason: "invalid" });
    return json(await checkUsername(env.JAMFUL_D1, user, name));
  });

  router.put("/me/username", async (c) => {
    const { request, env } = c;
    const user = await requireSignedUp(request, env);
    const body = await readJsonObject(request);
    const username = requireString(body, "username", 64);
    await enforceRateLimit(env, request, "usernameChangePerUser", user.id);
    const updated = await changeUsername(env.JAMFUL_D1, user, username);
    syncSoon(c, user.id);
    return json(toMe(updated));
  });
}
