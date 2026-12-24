/**
 * Rooms and presence: who is on a game right now, and its chat.
 *
 * A game has one Durable Object, which splits visitors into rooms of
 * `ROOM_SIZE`. Nobody picks a room and nobody is moved once placed. A room can
 * only be seen through the game's own address.
 *
 * Two ways to be in a room, for the same `sid`:
 * - a lease, `POST /v2/presence`, which works with no Jamful UI open;
 * - a WebSocket, `GET /v2/room`, held by an open popup or side panel.
 */

export const ROOM_SIZE = 25;
export const CHAT_MAX_LENGTH = 200;
/** Messages kept per room. Older ones, and any older than a day, are dropped. */
export const CHAT_HISTORY = 50;
export const CHAT_TTL_MS = 24 * 60 * 60 * 1000;
/** At most this many messages per person per `CHAT_WINDOW_MS`. */
export const CHAT_BURST = 5;
export const CHAT_WINDOW_MS = 10_000;

/** The extension renews its lease this often while someone keeps playing. */
export const PRESENCE_RENEW_MS = 10 * 60_000;
/** A lease not renewed for this long is over (crashed or sleeping browser). */
export const PRESENCE_LEASE_MS = 12 * 60_000;

/** A random id for one visit to one game. Secret to the browser: it can end the visit. */
export const VISIT_ID_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

/**
 * `POST /v2/presence` starts or renews a visit; `POST /v2/presence/stop` ends it.
 * Both return `OkResponse` and work signed out. With a valid token the person
 * appears under their username.
 */
export type PresenceRequest = {
  /** Page URL of the game. The server keeps only origin + path. */
  url: string;
  sid: string;
  /** Page title, used as the game's name for friends when it is not in the registry. */
  title?: string;
  /** Also show friends this game. Only ever true for a liked game with sharing on. */
  share?: boolean;
};

export type PresenceStopRequest = { url: string; sid: string };

/** Someone in the room. */
export type RoomPerson = {
  /** The user id when signed up, else an opaque id that is not the `sid`. */
  id: string;
  /** Null when signed out. */
  username: string | null;
};

export type RoomMessage = {
  id: string;
  user_id: string;
  username: string;
  text: string;
  /** Epoch ms. */
  at: number;
};

/**
 * `GET /v2/room?url=<page url>` with `Upgrade: websocket`.
 *
 * Browsers cannot set headers on a WebSocket, so credentials travel as
 * subprotocols: `["jamful", "sid.<sid>", "jwt.<token>"?, "hidden"?]`. The
 * server answers with `jamful`. `hidden` reads the room without appearing in it.
 */
export const ROOM_PROTOCOL = "jamful";

export type RoomServerEvent =
  | {
      type: "hello";
      /** Your own `RoomPerson.id`, whether or not you appear in `people`. */
      you: string;
      people: RoomPerson[];
      /** Oldest first. */
      messages: RoomMessage[];
      /** False when signed out or not yet verified: chat is read-only. */
      can_post: boolean;
    }
  | { type: "join"; person: RoomPerson }
  | { type: "leave"; id: string }
  /** Sent to everyone in the room, including the author. */
  | { type: "say"; message: RoomMessage }
  | { type: "error"; error: RoomErrorCode };

export type RoomErrorCode = "verification_required" | "too_fast" | "no_links" | "invalid_request";

export type RoomClientEvent = { type: "say"; text: string };

/** Sent as plain text to keep the connection open; the server answers `pong` without waking. */
export const ROOM_PING = "ping";
export const ROOM_PONG = "pong";

/** `POST /v2/reports`, account required. Returns `OkResponse`. */
export type ReportRequest = {
  user_id: string;
  url: string;
  /** What they said, when a message was reported. */
  text?: string;
};

export const MAX_REPORTS_PER_HOUR = 20;
