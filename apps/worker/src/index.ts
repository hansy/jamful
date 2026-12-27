import { resolveHandle, syncDue } from "./atproto/sync";
import { ApiError, corsHeaders, errorResponse, withCors } from "./http";
import { logWorkerError } from "./public-errors";
import { Router } from "./router";
import { registerV1Routes } from "./routes/v1";
import { registerAccountRoutes } from "./routes/v2-account";
import { registerGamesRoutes } from "./routes/v2-games";
import { registerLibraryRoutes } from "./routes/v2-library";
import { registerOAuthRoutes } from "./routes/v2-oauth";
import { registerDevRoutes, registerPresenceRoutes } from "./routes/v2-presence";
import { registerSocialRoutes } from "./routes/v2-social";
import { registerSquadRoutes } from "./routes/v2-squads";
import { registerUsageRoutes } from "./routes/v2-usage";
import { pruneUsage } from "./usage";

/** As in `triggers.crons`. */
const CRON_MS = 5 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

const router = new Router();
registerV1Routes(router);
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
    // The cron runs every five minutes, so this is once a day, at midnight UTC.
    if (scheduledTime % DAY_MS < CRON_MS) {
      await pruneUsage(env.JAMFUL_D1).catch((error) => logWorkerError("usage prune failed", error));
    }
    await syncDue(env);
  },
} satisfies ExportedHandler<Env>;
