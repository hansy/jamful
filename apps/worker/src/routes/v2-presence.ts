import type { DevOutboxResponse } from "@jamful/shared";
import { hashEmail, normalizeEmail } from "../email";
import { getFeed } from "../feed";
import { ApiError, devFlag, json } from "../http";
import type { Router } from "../router";
import { requireUser } from "../session";

export function registerPresenceRoutes(router: Router): void {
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
