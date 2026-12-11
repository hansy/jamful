import type { DevOutboxResponse, OkResponse } from "@jamful/shared";
import { hashEmail, normalizeEmail } from "../email";
import { getFeed } from "../feed";
import { parseFeedback, storeFeedback } from "../feedback";
import { enforceRateLimit } from "../rate-limit";
import { ApiError, devFlag, json, readJsonObject } from "../http";
import { parseHeartbeat } from "../presence";
import type { Router } from "../router";
import { requireUser } from "../session";
import { canCustomizeUsername } from "../users";

const OK: OkResponse = { ok: true };

export function registerPresenceRoutes(router: Router): void {
  router.post("/v2/presence/heartbeat", async ({ request, env }) => {
    const user = await requireUser(request, env);
    const body = await readJsonObject(request);
    const game = parseHeartbeat(body, devFlag(env, request, "ALLOW_INSECURE_GAME_URLS"));
    const stub = env.USER_PRESENCE.get(env.USER_PRESENCE.idFromName(user.id));
    await stub.heartbeat(user.id, game);
    return json(OK);
  });

  router.post("/v2/presence/stop", async ({ request, env }) => {
    const user = await requireUser(request, env);
    const stub = env.USER_PRESENCE.get(env.USER_PRESENCE.idFromName(user.id));
    await stub.stop(user.id);
    return json(OK);
  });

  // Private note from a player to a game's developer. Write-only: no read route yet.
  router.post("/v2/feedback", async ({ request, env }) => {
    const user = await requireUser(request, env);
    // A developer should be able to trust who a note came from: email or X first.
    if (!canCustomizeUsername(user)) {
      throw new ApiError("verification_required", "Verify an email address or link X to send feedback.");
    }
    const body = await readJsonObject(request);
    const input = parseFeedback(body, devFlag(env, request, "ALLOW_INSECURE_GAME_URLS"));
    await enforceRateLimit(env, request, "feedbackPerUser", user.id);
    await storeFeedback(env.JAMFUL_D1, user.id, input);
    return json(OK);
  });

  router.get("/v2/feed", async ({ request, env }) => {
    const user = await requireUser(request, env);
    return json(await getFeed(env.JAMFUL_D1, user.id), 200, { "Cache-Control": "no-store" });
  });
}

/**
 * `GET /v2/dev/outbox?email=`: the latest code for an email, for local testing.
 * 404 unless EMAIL_DEV_OUTBOX=1 and the request host is local.
 */
export function registerDevRoutes(router: Router): void {
  router.get("/v2/dev/outbox", async ({ request, env, url }) => {
    if (!devFlag(env, request, "EMAIL_DEV_OUTBOX")) throw new ApiError("not_found");
    const email = normalizeEmail(url.searchParams.get("email") ?? "");
    const emailHash = await hashEmail(env, email);
    const row = await env.JAMFUL_D1.prepare(`SELECT code FROM dev_email_outbox WHERE email_hash = ?`)
      .bind(emailHash)
      .first<{ code: string }>();
    if (!row) throw new ApiError("not_found", "No code has been sent to that address.");
    const response: DevOutboxResponse = { code: row.code };
    return json(response, 200, { "Cache-Control": "no-store" });
  });
}
