import type { OkResponse } from "@jamful/shared";
import { clientIp, json, readJsonObject } from "../http";
import { enforceRateLimit } from "../rate-limit";
import type { Router } from "../router";
import { countUsage, parseUsageEvent } from "../usage";

const OK: OkResponse = { ok: true };

export function registerUsageRoutes(router: Router): void {
  // Anonymous. Deliberately never reads Authorization, so this can't be tied
  // to an account even if a client sends a token. Never log the body, its URL or the IP.
  router.post("/usage", async ({ request, env }) => {
    await enforceRateLimit(env, request, "usagePerIp", clientIp(request));
    const event = parseUsageEvent(await readJsonObject(request));
    if (event) await countUsage(env.JAMFUL_D1, event);
    return json(OK);
  });
}
