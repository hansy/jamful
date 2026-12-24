/** An open popup's or panel's connection to the room of the game beside it. Contract: @jamful/shared room.ts. */
import { browser } from "wxt/browser";
import {
  CHAT_HISTORY,
  ROOM_PING,
  ROOM_PONG,
  ROOM_PROTOCOL,
  type RoomClientEvent,
  type RoomErrorCode,
  type RoomMessage,
  type RoomPerson,
  type RoomServerEvent,
} from "@jamful/shared";
import { getConfiguredApiBaseOrNull } from "./runtime-config";
import { STORAGE_KEYS } from "./storage-keys";

export type RoomState = {
  /** True once the server has said who is here. Stays true through a short reconnect. */
  ready: boolean;
  /** Your own id in `people`. */
  you: string | null;
  people: RoomPerson[];
  /** Oldest first. */
  messages: RoomMessage[];
  canPost: boolean;
  /** Why the last message was refused. A new object each time. */
  refused: { error: RoomErrorCode } | null;
};

export const CLOSED_ROOM: RoomState = {
  ready: false,
  you: null,
  people: [],
  messages: [],
  canPost: false,
  refused: null,
};

export type RoomConnection = {
  /** False when there is no open connection; keep the text then. */
  say(text: string): boolean;
  close(): void;
};

/** Often enough that nothing on the way drops a quiet connection. */
const PING_MS = 45_000;
const PONG_WAIT_MS = 10_000;
const RETRY_MAX_MS = 60_000;

export function connectRoom(
  room: { url: string; sid: string; hidden: boolean },
  onChange: (state: RoomState) => void,
): RoomConnection {
  let state = CLOSED_ROOM;
  let socket: WebSocket | null = null;
  let closed = false;
  let failures = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  let ping: ReturnType<typeof setInterval> | undefined;
  let pong: ReturnType<typeof setTimeout> | undefined;

  const set = (next: Partial<RoomState>) => {
    state = { ...state, ...next };
    if (!closed) onChange(state);
  };

  const open = async () => {
    const base = getConfiguredApiBaseOrNull();
    const token = (await browser.storage.local.get(STORAGE_KEYS.accessToken))[STORAGE_KEYS.accessToken];
    if (closed || !base) return;
    const protocols = [ROOM_PROTOCOL, `sid.${room.sid}`];
    if (typeof token === "string" && token) protocols.push(`jwt.${token}`);
    if (room.hidden) protocols.push("hidden");
    const ws = new WebSocket(`${base.replace(/^http/, "ws")}/v2/room?url=${encodeURIComponent(room.url)}`, protocols);
    socket = ws;
    ws.onopen = () => {
      ping = setInterval(() => {
        ws.send(ROOM_PING);
        clearTimeout(pong);
        pong = setTimeout(() => ws.close(), PONG_WAIT_MS);
      }, PING_MS);
    };
    ws.onmessage = (event) => {
      if (event.data === ROOM_PONG) return clearTimeout(pong);
      try {
        receive(JSON.parse(String(event.data)) as RoomServerEvent);
      } catch {
        /* not something this version understands */
      }
    };
    ws.onclose = () => {
      clearInterval(ping);
      clearTimeout(pong);
      if (socket === ws) socket = null;
      if (closed) return;
      failures += 1;
      // Spread out, so a server restart is not followed by everyone at once.
      retry = setTimeout(() => void open(), Math.min(RETRY_MAX_MS, 1000 * 2 ** failures) * (0.5 + Math.random() / 2));
    };
  };

  const receive = (event: RoomServerEvent) => {
    switch (event.type) {
      case "hello":
        failures = 0;
        return set({
          ready: true,
          you: event.you,
          people: event.people,
          messages: event.messages,
          canPost: event.can_post,
        });
      case "join":
        return set({ people: [...state.people.filter((p) => p.id !== event.person.id), event.person] });
      case "leave":
        return set({ people: state.people.filter((p) => p.id !== event.id) });
      case "say":
        return set({ messages: [...state.messages, event.message].slice(-CHAT_HISTORY) });
      case "error":
        return set({ refused: { error: event.error } });
    }
  };

  void open();

  return {
    say(text) {
      if (socket?.readyState !== WebSocket.OPEN) return false;
      socket.send(JSON.stringify({ type: "say", text } satisfies RoomClientEvent));
      return true;
    },
    close() {
      closed = true;
      clearTimeout(retry);
      clearInterval(ping);
      clearTimeout(pong);
      socket?.close();
    },
  };
}
