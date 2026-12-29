import type { OkResponse } from "@jamful/shared";
import { syncSoon } from "../atproto/sync";
import { addFriendByCode, getFriendCode } from "../friend-codes";
import { blockUser, listBlocks, listFriends, removeFriend, unblockUser } from "../friends";
import { afterParam, ApiError, clientIp, json, readJsonObject, requireString, searchParam } from "../http";
import { enforceRateLimit } from "../rate-limit";
import type { Router } from "../router";
import { requireUser } from "../session";
import { leaveSquadOf } from "../squads";

const OK: OkResponse = { ok: true };
const FRIEND_CODE_MAX_INPUT = 64;

function userIdParam(params: Record<string, string>): string {
  const id = params.userId ?? "";
  if (!id || id.length > 128) throw new ApiError("invalid_request", "User id required.");
  return id;
}

export function registerSocialRoutes(router: Router): void {
  // ---- Friends -------------------------------------------------------------

  router.get("/friends", async ({ request, env, url }) => {
    const user = await requireUser(request, env);
    return json(await listFriends(env.JAMFUL_D1, user.id, afterParam(url), searchParam(url)));
  });

  router.post("/friends", async (c) => {
    const { request, env } = c;
    const user = await requireUser(request, env);
    const code = requireString(await readJsonObject(request), "code", FRIEND_CODE_MAX_INPUT);
    await enforceRateLimit(env, request, "friendCodesPerUser", user.id);
    await enforceRateLimit(env, request, "friendCodesPerIp", clientIp(request));
    const result = await addFriendByCode(env.JAMFUL_D1, user, code);
    if (result.added) syncSoon(c, user.id, result.friend.id);
    return json(result);
  });

  router.delete("/friends/:userId", async (c) => {
    const { request, env, params } = c;
    const user = await requireUser(request, env);
    await removeFriend(env.JAMFUL_D1, user, userIdParam(params));
    syncSoon(c, user.id, userIdParam(params));
    return json(OK);
  });

  // ---- Blocks --------------------------------------------------------------

  router.get("/blocks", async ({ request, env }) => {
    const user = await requireUser(request, env);
    return json(await listBlocks(env.JAMFUL_D1, user.id));
  });

  router.post("/blocks", async (c) => {
    const { request, env } = c;
    const user = await requireUser(request, env);
    const body = await readJsonObject(request);
    const target = requireString(body, "user_id", 128);
    await blockUser(env.JAMFUL_D1, user, target);
    await leaveSquadOf(env.JAMFUL_D1, user.id, target);
    syncSoon(c, user.id, target);
    return json(OK);
  });

  router.delete("/blocks/:userId", async ({ request, env, params }) => {
    const user = await requireUser(request, env);
    await unblockUser(env.JAMFUL_D1, user, userIdParam(params));
    return json(OK);
  });

  // ---- Friend codes --------------------------------------------------------

  router.get("/friend-code", async ({ request, env }) => {
    const user = await requireUser(request, env);
    return json(await getFriendCode(env.JAMFUL_D1, user.id));
  });
}
