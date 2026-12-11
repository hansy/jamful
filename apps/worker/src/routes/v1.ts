/**
 * Legacy unversioned routes for extension 0.1.2 (Chrome Web Store).
 * They answer with valid, empty shapes so old installs keep working without
 * doing anything. Error bodies keep the v1 `{ error, message? }` form.
 */
import { signAccessToken } from "../auth-jwt";
import { getRegistryGames } from "../games";
import { ApiError, json, requireVar } from "../http";
import type { RouteContext, Router } from "../router";
import { verifyRequestToken } from "../session";
import { authorizeUrlFromRequest, exchangeXCode, resolveXUser } from "../x-account";

// The v1 response shapes are frozen here so the worker doesn't depend on the
// legacy types in @jamful/shared, which are being removed.
const NEVER_SYNCED = {
  status: "never",
  last_synced_at: null,
  error_message: null,
  active_run: null,
  last_run: null,
};

async function requireV1Token(c: RouteContext): Promise<void> {
  const payload = await verifyRequestToken(c.request, c.env);
  if (!payload) throw new ApiError("unauthorized");
}

export function registerV1Routes(router: Router): void {
  router.get("/health", () => json({ ok: true }));

  router.post("/auth/x/authorize-url", async ({ request, env }) => {
    return json({ authorization_url: await authorizeUrlFromRequest(request, env) });
  });

  // Old response shape. No refresh token is requested or stored any more.
  router.post("/auth/x/token", async ({ request, env }) => {
    const secret = requireVar(env, "JWT_SECRET");
    const xUser = await exchangeXCode(request, env);
    const user = await resolveXUser(env.JAMFUL_D1, xUser, null);
    const avatarUrl = user.avatar_url ?? xUser.profile_image_url ?? "";
    const access_token = await signAccessToken(
      { sub: user.id, xid: xUser.id, name: xUser.name, av: avatarUrl },
      secret,
    );
    return json({
      access_token,
      token_type: "Bearer",
      user_id: user.id,
      x_username: xUser.username,
      user: {
        id: user.id,
        x_user_id: xUser.id,
        x_username: xUser.username,
        name: xUser.name,
        avatar_url: avatarUrl,
      },
      graph_sync: { status: "never", last_synced_at: null, error_message: null },
      avatar_url: avatarUrl,
    });
  });

  router.post("/graph/resync", async (c) => {
    await requireV1Token(c);
    return json(
      { error: "graph_sync_removed", message: "X followings sync is no longer supported." },
      410,
    );
  });

  router.get("/graph/status", async (c) => {
    await requireV1Token(c);
    return json(NEVER_SYNCED);
  });

  router.get("/games", async (c) => {
    await requireV1Token(c);
    return json(getRegistryGames());
  });

  router.get("/users/directory", async (c) => {
    await requireV1Token(c);
    return json({ users: [] });
  });

  const followStub = async (c: RouteContext) => {
    await requireV1Token(c);
    return json({ ok: true });
  };
  router.post("/users/:userId/follow", followStub);
  router.delete("/users/:userId/follow", followStub);

  router.post("/presence/heartbeat", async (c) => {
    await requireV1Token(c);
    return json({ ok: true });
  });

  router.post("/presence/stop", async (c) => {
    await requireV1Token(c);
    return json({ ok: true });
  });

  router.get("/feed", async (c) => {
    await requireV1Token(c);
    return json([]);
  });
}
