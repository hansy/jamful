import { ApiError, corsHeaders, errorResponse, withCors } from "./http";
import { logWorkerError } from "./public-errors";
import { RoomDO } from "./room-do";
import { Router } from "./router";
import { registerV1Routes } from "./routes/v1";
import { registerAccountRoutes } from "./routes/v2-account";
import { registerGamesRoutes } from "./routes/v2-games";
import { registerDevRoutes, registerPresenceRoutes } from "./routes/v2-presence";
import { registerRoomRoutes } from "./routes/v2-rooms";
import { registerSocialRoutes } from "./routes/v2-social";
import { registerUsageRoutes } from "./routes/v2-usage";

export { RoomDO };

const router = new Router();
registerV1Routes(router);
registerAccountRoutes(router);
registerSocialRoutes(router);
registerGamesRoutes(router);
registerPresenceRoutes(router);
registerRoomRoutes(router);
registerUsageRoutes(router);
registerDevRoutes(router);

async function handleFetch(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const url = new URL(request.url);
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
    // A WebSocket upgrade must go back exactly as made: copying it would drop the socket.
    if (response.webSocket) return response;
    return withCors(response, request, env);
  },
} satisfies ExportedHandler<Env>;
