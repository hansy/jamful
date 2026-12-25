import type { OkResponse, SavedGamesResponse } from "@jamful/shared";
import { syncSoon } from "../atproto/sync";
import { getDiscover, getProfile, setCurated } from "../curated";
import { follow, listFollows, unfollow } from "../follows";
import { ApiError, devFlag, json, readJsonObject, requireString } from "../http";
import { enforceRateLimit, limitIp } from "../rate-limit";
import type { RouteContext, Router } from "../router";
import { listSaved, removeSaved, saveGames } from "../saved";
import { requireUser } from "../session";
import { canCustomizeUsername, type UserRow } from "../users";

const OK: OkResponse = { ok: true };
const PRIVATE = { "Cache-Control": "no-store" };

/** Saving to the server and following need a real account, not a passing anonymous one. */
async function requireSignedUp({ request, env }: RouteContext): Promise<UserRow> {
  const user = await requireUser(request, env);
  if (!canCustomizeUsername(user)) throw new ApiError("verification_required", "Sign up to do that.");
  return user;
}

function userIdParam(params: Record<string, string>): string {
  const id = params.userId ?? "";
  if (!id || id.length > 128) throw new ApiError("invalid_request", "User id required.");
  return id;
}

export function registerLibraryRoutes(router: Router): void {
  // ---- Saved games: private, only ever the caller's own ----------------------

  router.get("/v2/saved", async (c) => {
    const user = await requireSignedUp(c);
    const response: SavedGamesResponse = { games: await listSaved(c.env.JAMFUL_D1, user.id) };
    return json(response, 200, PRIVATE);
  });

  router.post("/v2/saved", async (c) => {
    const { request, env } = c;
    const user = await requireSignedUp(c);
    const body = await readJsonObject(request);
    await enforceRateLimit(env, request, "savedWritesPerUser", user.id);
    await saveGames(env.JAMFUL_D1, user.id, body.games, devFlag(env, request, "ALLOW_INSECURE_GAME_URLS"));
    syncSoon(c, user.id);
    return json(OK);
  });

  router.post("/v2/saved/remove", async (c) => {
    const { request, env } = c;
    const user = await requireSignedUp(c);
    const body = await readJsonObject(request);
    await enforceRateLimit(env, request, "savedWritesPerUser", user.id);
    await removeSaved(env.JAMFUL_D1, user.id, body.urls, devFlag(env, request, "ALLOW_INSECURE_GAME_URLS"));
    syncSoon(c, user.id);
    return json(OK);
  });

  // ---- Curated: public ----------------------------------------------------------

  router.put("/v2/saved/curated", async (c) => {
    const { request, env } = c;
    const user = await requireSignedUp(c);
    const body = await readJsonObject(request);
    if (typeof body.curated !== "boolean") throw new ApiError("invalid_request", "curated must be true or false.");
    const url = requireString(body, "url", 4096);
    await enforceRateLimit(env, request, "savedWritesPerUser", user.id);
    await setCurated(env.JAMFUL_D1, user.id, url, body.curated, devFlag(env, request, "ALLOW_INSECURE_GAME_URLS"));
    syncSoon(c, user.id);
    return json(OK);
  });

  router.get("/v2/people/:username", async ({ request, env, params }) => {
    await limitIp(env, request);
    return json(await getProfile(env.JAMFUL_D1, params.username ?? ""), 200, { "Cache-Control": "public, max-age=60" });
  });

  router.get("/v2/discover", async (c) => {
    const user = await requireSignedUp(c);
    return json(await getDiscover(c.env.JAMFUL_D1, user.id), 200, PRIVATE);
  });

  // ---- Following ---------------------------------------------------------------

  router.get("/v2/following", async (c) => {
    const user = await requireSignedUp(c);
    return json(await listFollows(c.env.JAMFUL_D1, user.id), 200, PRIVATE);
  });

  router.post("/v2/following", async (c) => {
    const { request, env } = c;
    const user = await requireSignedUp(c);
    const username = requireString(await readJsonObject(request), "username", 64);
    await enforceRateLimit(env, request, "followsPerUser", user.id);
    const followed = await follow(env.JAMFUL_D1, user, username);
    syncSoon(c, user.id, followed.id);
    return json(followed);
  });

  router.delete("/v2/following/:userId", async (c) => {
    const user = await requireSignedUp(c);
    await unfollow(c.env.JAMFUL_D1, user.id, userIdParam(c.params));
    syncSoon(c, user.id);
    return json(OK);
  });

  router.delete("/v2/followers/:userId", async (c) => {
    const user = await requireSignedUp(c);
    const follower = userIdParam(c.params);
    await unfollow(c.env.JAMFUL_D1, follower, user.id);
    syncSoon(c, follower);
    return json(OK);
  });
}
