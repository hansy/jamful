import { resolveHandle, syncDue } from "./atproto/sync";
import { removeOldRateLimits, removeOldSignIns, removeUnusedAccounts } from "./cleanup";
import { ApiError, corsHeaders, errorResponse, json, withCors } from "./http";
import { logWorkerError } from "./public-errors";
import { limitIp } from "./rate-limit";
import { Router } from "./router";
import { registerAccountRoutes } from "./routes/account";
import { registerGamesRoutes } from "./routes/games";
import { registerLibraryRoutes } from "./routes/library";
import { registerOAuthRoutes } from "./routes/oauth";
import { registerDevRoutes, registerPresenceRoutes } from "./routes/presence";
import { registerSocialRoutes } from "./routes/social";
import { registerSquadRoutes } from "./routes/squads";
import { registerUsageRoutes } from "./routes/usage";
import { pruneUsage } from "./usage";

/** As in `triggers.crons`. */
const CRON_MS = 5 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const router = new Router();
router.get("/health", () => json({ ok: true }));
registerAccountRoutes(router);
registerOAuthRoutes(router);
registerSocialRoutes(router);
registerLibraryRoutes(router);
registerGamesRoutes(router);
registerPresenceRoutes(router);
registerSquadRoutes(router);
registerUsageRoutes(router);
registerDevRoutes(router);

async function handleFetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  await limitIp(env, request, env.REQUEST_LIMIT);
  const url = new URL(request.url);
  const handle = await resolveHandle(env, url);
  if (handle) return handle;
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const matched = router.match(request.method, path);
  if (!matched) throw new ApiError("not_found");
  return matched.handler({ request, env, ctx, url, params: matched.params });
}

export default {
  async fetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(request, env) });
    }
    let response: Response;
    try {
      response = await handleFetch(request, env, ctx);
    } catch (error) {
      if (error instanceof ApiError) {
        response = errorResponse(error);
      } else {
        logWorkerError("unhandled request error", error, {
          method: request.method,
          path: new URL(request.url).pathname,
        });
        response = errorResponse(new ApiError("internal_error"));
      }
    }
    return withCors(response, request, env);
  },
  async scheduled({ scheduledTime }, env): Promise<void> {
    const db = env.JAMFUL_D1;
    // One that fails must not keep the others from running.
    const run = (name: string, work: Promise<void>) =>
      work.catch((error) => logWorkerError(`${name} failed`, error));
    await run("sign-in cleanup", removeOldSignIns(db));
    // The cron runs every five minutes, so this is once a day, at midnight UTC.
    if (scheduledTime % DAY_MS < CRON_MS) {
      await run("usage prune", pruneUsage(db));
      await run("rate limit cleanup", removeOldRateLimits(db));
      await run("account cleanup", removeUnusedAccounts(db));
    }
    await syncDue(env);
  },
} satisfies ExportedHandler<Env>;
