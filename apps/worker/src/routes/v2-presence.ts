import { VISIT_ID_PATTERN, type DevOutboxResponse, type OkResponse } from "@jamful/shared";
import { hashEmail, normalizeEmail } from "../email";
import { getFeed } from "../feed";
import { requireGameUrl } from "../game-url";
import { ApiError, devFlag, json, readJsonObject } from "../http";
import { sanitizeTitle } from "../presence";
import { limitIp } from "../rate-limit";
import type { Router } from "../router";
import { savedKey } from "../saved";
import { requireUser } from "../session";

const OK: OkResponse = { ok: true };

function requireSid(value: unknown): string {
  if (typeof value !== "string" || !VISIT_ID_PATTERN.test(value)) {
    throw new ApiError("invalid_request", "sid is not valid.");
  }
  return value;
}

export function registerPresenceRoutes(router: Router): void {
  // What friends see: only games the player has curated, and nothing while Hidden, whatever a browser
  // that has not heard of the latest change says.
  router.post("/v2/presence", async ({ request, env }) => {
    await limitIp(env, request);
    const user = await requireUser(request, env);
    const body = await readJsonObject(request);
    const url = requireGameUrl(body.url, devFlag(env, request, "ALLOW_INSECURE_GAME_URLS"));
    const sid = requireSid(body.sid);
    const now = Date.now();
    const { meta } = await env.JAMFUL_D1.prepare(
      `INSERT INTO presence_current (user_id, session_id, url, title, join_url, started_at, last_seen_at)
      SELECT user_id, ?, ?, ?, NULL, ?, ? FROM saved_games
      WHERE user_id = ? AND key = ? AND curated_key IS NOT NULL
        AND EXISTS (SELECT 1 FROM users WHERE id = saved_games.user_id AND hidden = 0)
      ON CONFLICT(user_id) DO UPDATE SET
        session_id = excluded.session_id,
        url = excluded.url,
        title = excluded.title,
        started_at = CASE
          WHEN presence_current.session_id = excluded.session_id AND presence_current.url = excluded.url
          THEN presence_current.started_at ELSE excluded.started_at END,
        last_seen_at = excluded.last_seen_at`,
    )
      .bind(sid, url, sanitizeTitle(body.title), now, now, user.id, await savedKey(url))
      .run();
    if (!meta.changes) throw new ApiError("not_found", "Friends can't see that game.");
    return json(OK);
  });

  router.post("/v2/presence/stop", async ({ request, env }) => {
    await limitIp(env, request);
    const user = await requireUser(request, env);
    const sid = requireSid((await readJsonObject(request)).sid);
    await env.JAMFUL_D1.prepare(`DELETE FROM presence_current WHERE user_id = ? AND session_id = ?`)
      .bind(user.id, sid)
      .run();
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
