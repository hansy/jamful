/** Presence leases, the room WebSocket, and reports about people met there. */
import {
  CHAT_MAX_LENGTH,
  ROOM_PROTOCOL,
  VISIT_ID_PATTERN,
  type OkResponse,
  type RoomPerson,
} from "@jamful/shared";
import { cleanText } from "../chat-text";
import {
  ApiError,
  clientIp,
  devFlag,
  isAllowedOrigin,
  json,
  optionalString,
  readJsonObject,
  requireString,
} from "../http";
import { sanitizeTitle } from "../presence";
import { publicId } from "../public-id";
import { logWorkerError } from "../public-errors";
import { enforceRateLimit } from "../rate-limit";
import { ROOM_CONNECT_HEADER, type RoomConnect } from "../room-do";
import { gameRoom, requireGameUrl } from "../room-key";
import type { RouteContext, Router } from "../router";
import { optionalUser, requireUser } from "../session";
import { canCustomizeUsername, getUserById, type UserRow } from "../users";

const OK: OkResponse = { ok: true };

/**
 * Per-IP limit held in memory at the edge, so it costs no D1 writes. It is only
 * a brake on abuse: without the binding, requests are served.
 */
async function limitIp(env: Env, request: Request): Promise<void> {
  if (!env.ROOM_LIMIT || devFlag(env, request, "DEV_RELAX_RATE_LIMITS")) return;
  let allowed = true;
  try {
    allowed = (await env.ROOM_LIMIT.limit({ key: clientIp(request) })).success;
  } catch (error) {
    logWorkerError("rate limiter unavailable", error);
  }
  if (!allowed) throw new ApiError("rate_limited", undefined, { "Retry-After": "60" });
}

/** The signed-in user or null. A token that is present but bad is an error, not "signed out". */
async function callerIfAny({ request, env }: RouteContext): Promise<UserRow | null> {
  if (!request.headers.has("Authorization")) return null;
  return requireUser(request, env);
}

function requireSid(value: unknown): string {
  if (typeof value !== "string" || !VISIT_ID_PATTERN.test(value)) {
    throw new ApiError("invalid_request", "sid is not valid.");
  }
  return value;
}

/** Signed-out people get an id derived from the visit, because the `sid` itself is secret. */
async function personFor(user: UserRow | null, sid: string): Promise<RoomPerson> {
  if (user) return { id: user.id, username: user.username };
  return { id: await publicId("visitor", sid), username: null };
}

export function registerRoomRoutes(router: Router): void {
  router.post("/v2/presence", async (c) => {
    const { request, env } = c;
    await limitIp(env, request);
    const user = await callerIfAny(c);
    const body = await readJsonObject(request);
    const url = requireGameUrl(body.url, devFlag(env, request, "ALLOW_INSECURE_GAME_URLS"));
    const sid = requireSid(body.sid);
    await gameRoom(env, url).arrive({ sid, person: await personFor(user, sid) });

    // What friends see. Only written while the player shares this game.
    if (user && body.share === true) {
      const now = Date.now();
      await env.JAMFUL_D1.prepare(
        `INSERT INTO presence_current (user_id, session_id, url, title, join_url, started_at, last_seen_at)
        VALUES (?, ?, ?, ?, NULL, ?, ?)
        ON CONFLICT(user_id) DO UPDATE SET
          session_id = excluded.session_id,
          url = excluded.url,
          title = excluded.title,
          started_at = CASE
            WHEN presence_current.session_id = excluded.session_id AND presence_current.url = excluded.url
            THEN presence_current.started_at ELSE excluded.started_at END,
          last_seen_at = excluded.last_seen_at`,
      )
        .bind(user.id, sid, url, sanitizeTitle(body.title), now, now)
        .run();
    } else if (user) {
      await deleteShared(env, user.id, sid);
    }
    return json(OK);
  });

  router.post("/v2/presence/stop", async (c) => {
    const { request, env } = c;
    await limitIp(env, request);
    const user = await callerIfAny(c);
    const body = await readJsonObject(request);
    const url = requireGameUrl(body.url, devFlag(env, request, "ALLOW_INSECURE_GAME_URLS"));
    const sid = requireSid(body.sid);
    await gameRoom(env, url).leave(sid);
    if (user) await deleteShared(env, user.id, sid);
    return json(OK);
  });

  // Credentials travel as subprotocols (see shared/room.ts). Never log them.
  router.get("/v2/room", async ({ request, env, url }) => {
    await limitIp(env, request);
    const origin = request.headers.get("Origin");
    if (origin && !isAllowedOrigin(origin, request, env)) {
      return json({ error: "unauthorized", message: "Origin not allowed." }, 403);
    }
    const protocols = (request.headers.get("Sec-WebSocket-Protocol") ?? "").split(",").map((p) => p.trim());
    if (request.headers.get("Upgrade")?.toLowerCase() !== "websocket" || !protocols.includes(ROOM_PROTOCOL)) {
      throw new ApiError("invalid_request", "Expected a jamful WebSocket.");
    }
    const value = (prefix: string) => protocols.find((p) => p.startsWith(prefix))?.slice(prefix.length);
    const gameUrl = requireGameUrl(url.searchParams.get("url"), devFlag(env, request, "ALLOW_INSECURE_GAME_URLS"));
    const sid = requireSid(value("sid."));

    // A bad or expired token still gets to watch, signed out.
    const token = value("jwt.");
    const user = token
      ? await optionalUser(new Request(request.url, { headers: { Authorization: `Bearer ${token}` } }), env)
      : null;
    const connect: RoomConnect = {
      sid,
      person: await personFor(user, sid),
      canPost: !!user && canCustomizeUsername(user),
      hidden: protocols.includes("hidden"),
    };
    // Fresh headers, so nothing the client sent can pose as `connect`.
    return gameRoom(env, gameUrl).fetch("https://room/", {
      headers: { Upgrade: "websocket", [ROOM_CONNECT_HEADER]: encodeURIComponent(JSON.stringify(connect)) },
    });
  });

  router.post("/v2/reports", async ({ request, env }) => {
    const user = await requireUser(request, env);
    const body = await readJsonObject(request);
    const reportedId = requireString(body, "user_id", 128);
    const gameUrl = requireGameUrl(body.url, devFlag(env, request, "ALLOW_INSECURE_GAME_URLS"));
    const text = cleanText(optionalString(body, "text") ?? "");
    if ([...text].length > CHAT_MAX_LENGTH) throw new ApiError("invalid_request", "text is too long.");
    if (reportedId === user.id) throw new ApiError("invalid_request", "You can't report yourself.");
    await enforceRateLimit(env, request, "reportsPerUser", user.id);
    if (!(await getUserById(env.JAMFUL_D1, reportedId))) throw new ApiError("user_not_found", "No such user.");
    await env.JAMFUL_D1.prepare(
      `INSERT INTO reports (id, reporter_id, reported_id, game_url, text, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    )
      .bind(crypto.randomUUID(), user.id, reportedId, gameUrl, text || null, Date.now())
      .run();
    return json(OK);
  });
}

async function deleteShared(env: Env, userId: string, sid: string): Promise<void> {
  await env.JAMFUL_D1.prepare(`DELETE FROM presence_current WHERE user_id = ? AND session_id = ?`)
    .bind(userId, sid)
    .run();
}
