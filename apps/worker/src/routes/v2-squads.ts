/** Squads. Every route answers with the whole `SquadState`, so nothing holds a connection. */
import type { SquadGame } from "@jamful/shared";
import { requireGameUrl } from "../game-url";
import { ApiError, devFlag, json, readJsonObject, requireString } from "../http";
import { sanitizeTitle } from "../presence";
import type { RouteContext, Router } from "../router";
import { requireUser } from "../session";
import { declineSquad, inviteToSquad, joinSquad, leaveSquad, setReady, syncSquad } from "../squads";

const PRIVATE = { "Cache-Control": "no-store" };

function requireBoolean(body: Record<string, unknown>, key: string): boolean {
  const value = body[key];
  if (typeof value !== "boolean") throw new ApiError("invalid_request", `${key} must be true or false.`);
  return value;
}

function optionalGame(raw: unknown, allowInsecureLocal: boolean): SquadGame | null {
  if (raw === undefined || raw === null) return null;
  const { url: rawUrl, title } = raw as Record<string, unknown>;
  const url = requireGameUrl(rawUrl, allowInsecureLocal);
  return { url, title: sanitizeTitle(title) ?? new URL(url).hostname };
}

export function registerSquadRoutes(router: Router): void {
  const route = (
    path: string,
    handle: (c: RouteContext, userId: string, body: Record<string, unknown>) => Promise<unknown>,
  ) =>
    router.post(`/v2/squad/${path}`, async (c) => {
      const user = await requireUser(c.request, c.env);
      return json(await handle(c, user.id, await readJsonObject(c.request)), 200, PRIVATE);
    });

  route("sync", ({ env }, userId, body) => syncSquad(env.JAMFUL_D1, userId, requireBoolean(body, "present")));
  route("invite", ({ request, env }, userId, body) => {
    const game = optionalGame(body.game, devFlag(env, request, "ALLOW_INSECURE_GAME_URLS"));
    return inviteToSquad(env.JAMFUL_D1, userId, requireString(body, "user_id", 128), game);
  });
  route("join", ({ env }, userId, body) => joinSquad(env.JAMFUL_D1, userId, requireString(body, "squad_id", 64)));
  route("decline", ({ env }, userId, body) => declineSquad(env.JAMFUL_D1, userId, requireString(body, "squad_id", 64)));
  route("ready", ({ env }, userId, body) => {
    if (!Number.isInteger(body.moves)) throw new ApiError("invalid_request", "moves is required.");
    return setReady(env.JAMFUL_D1, userId, requireBoolean(body, "ready"), body.moves as number);
  });
  route("leave", ({ env }, userId) => leaveSquad(env.JAMFUL_D1, userId));
}
