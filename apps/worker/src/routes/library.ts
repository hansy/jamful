import { DISCOVER_ANONYMOUS_GAMES, type OkResponse, type SavedGamesResponse } from "@jamful/shared";
import { syncSoon } from "../atproto/sync";
import { getDiscover, getProfile, setCurated } from "../curated";
import { follow, listFollows, relationTo, unfollow } from "../follows";
import { afterParam, ApiError, devFlag, json, readJsonObject, requireString, searchParam } from "../http";
import { enforceRateLimit, limitIp } from "../rate-limit";
import type { Router } from "../router";
import { listSaved, removeSaved, saveGames } from "../saved";
import { requireUser } from "../session";
import { isAnonymous } from "../users";

const OK: OkResponse = { ok: true };
const PRIVATE = { "Cache-Control": "no-store" };

function userIdParam(params: Record<string, string>): string {
  const id = params.userId ?? "";
  if (!id || id.length > 128) throw new ApiError("invalid_request", "User id required.");
  return id;
}

export function registerLibraryRoutes(router: Router): void {
  // ---- Saved games: private, only ever the caller's own ----------------------

  router.get("/saved", async (c) => {
    const user = await requireUser(c.request, c.env);
    const response: SavedGamesResponse = { games: await listSaved(c.env.JAMFUL_D1, user.id) };
    return json(response, 200, PRIVATE);
  });

  router.post("/saved", async (c) => {
    const { request, env } = c;
    const user = await requireUser(c.request, c.env);
    const body = await readJsonObject(request);
    await enforceRateLimit(env, request, "savedWritesPerUser", user.id);
    await saveGames(env.JAMFUL_D1, user.id, body.games, devFlag(env, request, "ALLOW_INSECURE_GAME_URLS"));
    syncSoon(c, user.id);
    return json(OK);
  });

  router.post("/saved/remove", async (c) => {
    const { request, env } = c;
    const user = await requireUser(c.request, c.env);
    const body = await readJsonObject(request);
    await enforceRateLimit(env, request, "savedWritesPerUser", user.id);
    await removeSaved(env.JAMFUL_D1, user.id, body.urls, devFlag(env, request, "ALLOW_INSECURE_GAME_URLS"));
    syncSoon(c, user.id);
    return json(OK);
  });

  // ---- Curated: public ----------------------------------------------------------

  router.put("/saved/curated", async (c) => {
    const { request, env } = c;
    const user = await requireUser(c.request, c.env);
    const body = await readJsonObject(request);
    if (typeof body.curated !== "boolean") throw new ApiError("invalid_request", "curated must be true or false.");
    const url = requireString(body, "url", 4096);
    await enforceRateLimit(env, request, "savedWritesPerUser", user.id);
    const before = body.curated_at;
    const now = Date.now();
    const at = Number.isSafeInteger(before) && (before as number) > 0 ? Math.min(before as number, now) : now;
    await setCurated(
      env.JAMFUL_D1,
      user.id,
      url,
      body.curated ? at : null,
      devFlag(env, request, "ALLOW_INSECURE_GAME_URLS"),
    );
    syncSoon(c, user.id);
    return json(OK);
  });

  router.get("/people/:username", async ({ request, env, params, url }) => {
    await limitIp(env, request);
    return json(await getProfile(env.JAMFUL_D1, params.username ?? "", url.searchParams.get("after")), 200, { "Cache-Control": "public, max-age=60" });
  });

  router.get("/people/:username/relation", async ({ request, env, params }) => {
    const user = await requireUser(request, env);
    return json(await relationTo(env.JAMFUL_D1, user.id, params.username ?? ""), 200, PRIVATE);
  });

  router.get("/discover", async (c) => {
    await limitIp(c.env, c.request);
    const user = await requireUser(c.request, c.env);
    return json(await getDiscover(c.env.JAMFUL_D1, user.id, isAnonymous(user) ? DISCOVER_ANONYMOUS_GAMES : undefined), 200, PRIVATE);
  });

  // ---- Following ---------------------------------------------------------------

  router.get("/following", async (c) => {
    const user = await requireUser(c.request, c.env);
    return json(await listFollows(c.env.JAMFUL_D1, user.id, afterParam(c.url), searchParam(c.url)), 200, PRIVATE);
  });

  router.post("/following", async (c) => {
    const { request, env } = c;
    const user = await requireUser(c.request, c.env);
    const username = requireString(await readJsonObject(request), "username", 64);
    await enforceRateLimit(env, request, "followsPerUser", user.id);
    const followed = await follow(env.JAMFUL_D1, user, username);
    syncSoon(c, user.id, followed.id);
    return json(followed);
  });

  router.delete("/following/:userId", async (c) => {
    const user = await requireUser(c.request, c.env);
    await unfollow(c.env.JAMFUL_D1, user.id, userIdParam(c.params));
    syncSoon(c, user.id);
    return json(OK);
  });

  router.delete("/followers/:userId", async (c) => {
    const user = await requireUser(c.request, c.env);
    const follower = userIdParam(c.params);
    await unfollow(c.env.JAMFUL_D1, follower, user.id);
    syncSoon(c, follower);
    return json(OK);
  });
}
