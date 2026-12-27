import { RANDOM_BATCH, type RandomGamesResponse } from "@jamful/shared";
import { randomGames } from "../games";
import { json } from "../http";
import { limitIp } from "../rate-limit";
import type { Router } from "../router";

export function registerGamesRoutes(router: Router): void {
  router.get("/v2/random", async ({ request, env }) => {
    await limitIp(env, request);
    const response: RandomGamesResponse = { games: await randomGames(env.JAMFUL_D1, RANDOM_BATCH) };
    return json(response, 200, { "Cache-Control": "no-store" });
  });
}
