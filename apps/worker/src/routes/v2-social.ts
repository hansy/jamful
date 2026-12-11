import type { OkResponse } from "@jamful/shared";
import {
  acceptFriendRequest,
  blockUser,
  cancelFriendRequest,
  declineFriendRequest,
  listBlocks,
  listFriends,
  removeFriend,
  sendFriendRequest,
  unblockUser,
} from "../friends";
import { ApiError, clientIp, json, readJsonObject, requireString } from "../http";
import { acceptInvite, getOrCreateInvite, previewInvite, resetInvite } from "../invites";
import { enforceRateLimit } from "../rate-limit";
import type { Router } from "../router";
import { requireUser } from "../session";

const OK: OkResponse = { ok: true };

function userIdParam(params: Record<string, string>): string {
  const id = params.userId ?? "";
  if (!id || id.length > 128) throw new ApiError("invalid_request", "User id required.");
  return id;
}

export function registerSocialRoutes(router: Router): void {
  // ---- Friends -------------------------------------------------------------

  router.get("/v2/friends", async ({ request, env }) => {
    const user = await requireUser(request, env);
    return json(await listFriends(env.JAMFUL_D1, user.id));
  });

  router.post("/v2/friends/requests", async ({ request, env }) => {
    const user = await requireUser(request, env);
    const body = await readJsonObject(request);
    const username = requireString(body, "username", 64);
    await enforceRateLimit(env, request, "friendRequestsPerUser", user.id);
    return json(await sendFriendRequest(env.JAMFUL_D1, user, username));
  });

  router.post("/v2/friends/requests/:userId/accept", async ({ request, env, params }) => {
    const user = await requireUser(request, env);
    await acceptFriendRequest(env.JAMFUL_D1, user, userIdParam(params));
    return json(OK);
  });

  router.post("/v2/friends/requests/:userId/decline", async ({ request, env, params }) => {
    const user = await requireUser(request, env);
    await declineFriendRequest(env.JAMFUL_D1, user, userIdParam(params));
    return json(OK);
  });

  router.delete("/v2/friends/requests/:userId", async ({ request, env, params }) => {
    const user = await requireUser(request, env);
    await cancelFriendRequest(env.JAMFUL_D1, user, userIdParam(params));
    return json(OK);
  });

  router.delete("/v2/friends/:userId", async ({ request, env, params }) => {
    const user = await requireUser(request, env);
    await removeFriend(env.JAMFUL_D1, user, userIdParam(params));
    return json(OK);
  });

  // ---- Blocks --------------------------------------------------------------

  router.get("/v2/blocks", async ({ request, env }) => {
    const user = await requireUser(request, env);
    return json(await listBlocks(env.JAMFUL_D1, user.id));
  });

  router.post("/v2/blocks", async ({ request, env }) => {
    const user = await requireUser(request, env);
    const body = await readJsonObject(request);
    await blockUser(env.JAMFUL_D1, user, requireString(body, "user_id", 128));
    return json(OK);
  });

  router.delete("/v2/blocks/:userId", async ({ request, env, params }) => {
    const user = await requireUser(request, env);
    await unblockUser(env.JAMFUL_D1, user, userIdParam(params));
    return json(OK);
  });

  // ---- Invites -------------------------------------------------------------

  router.get("/v2/invites/mine", async ({ request, env }) => {
    const user = await requireUser(request, env);
    return json(await getOrCreateInvite(env, user));
  });

  router.post("/v2/invites/reset", async ({ request, env }) => {
    const user = await requireUser(request, env);
    return json(await resetInvite(env, user));
  });

  // Public: called by the website's /add/:code page without credentials.
  router.get("/v2/invites/:code", async ({ request, env, params }) => {
    await enforceRateLimit(env, request, "invitePreviewPerIp", clientIp(request));
    return json(await previewInvite(env.JAMFUL_D1, params.code ?? ""));
  });

  router.post("/v2/invites/:code/accept", async ({ request, env, params }) => {
    const user = await requireUser(request, env);
    return json(await acceptInvite(env.JAMFUL_D1, user, params.code ?? ""));
  });
}
