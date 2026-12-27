import type { OkResponse } from "@jamful/shared";
import { clientIp, json, readJsonObject } from "../http";
import { logWorkerError } from "../public-errors";
import { enforceRateLimit } from "../rate-limit";
import type { Router } from "../router";
import { applyUsageReport, parseUsageReport, pruneUsage } from "../usage";

const OK: OkResponse = { ok: true };

export function registerUsageRoutes(router: Router): void {
  // Anonymous daily usage report. Deliberately never reads Authorization, so a
  // report can't be tied to an account even if a client sends a token. Never
  // log the body, its URLs or the IP.
  router.post("/v2/usage", async ({ request, env, ctx }) => {
    await enforceRateLimit(env, request, "usagePerIp", clientIp(request));
    const report = parseUsageReport(await readJsonObject(request));
    await applyUsageReport(env.JAMFUL_D1, report);

    // Opportunistic pruning of unpopular URLs Jamful doesn't know, about 1 request in 50.
    if (Math.random() < 0.02) {
      ctx.waitUntil(pruneUsage(env.JAMFUL_D1).catch((error) => logWorkerError("usage prune failed", error)));
    }
    return json(OK);
  });
}
