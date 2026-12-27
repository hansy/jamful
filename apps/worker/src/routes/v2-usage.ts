import type { OkResponse } from "@jamful/shared";
import { clientIp, json, readJsonObject } from "../http";
import { enforceRateLimit } from "../rate-limit";
import type { Router } from "../router";
import { applyUsageReport, parseUsageReport } from "../usage";

const OK: OkResponse = { ok: true };

export function registerUsageRoutes(router: Router): void {
  // Anonymous daily usage report. Deliberately never reads Authorization, so a
  // report can't be tied to an account even if a client sends a token. Never
  // log the body, its URLs or the IP.
  router.post("/v2/usage", async ({ request, env }) => {
    await enforceRateLimit(env, request, "usagePerIp", clientIp(request));
    const report = parseUsageReport(await readJsonObject(request));
    await applyUsageReport(env.JAMFUL_D1, report);
    return json(OK);
  });
}
