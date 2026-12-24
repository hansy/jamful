import {
  CHAT_BURST,
  CHAT_HISTORY,
  CHAT_MAX_LENGTH,
  CHAT_TTL_MS,
  CHAT_WINDOW_MS,
  PRESENCE_LEASE_MS,
  ROOM_PING,
  ROOM_PONG,
  ROOM_PROTOCOL,
  ROOM_SIZE,
  type RoomErrorCode,
  type RoomMessage,
  type RoomPerson,
  type RoomServerEvent,
} from "@jamful/shared";
import { DurableObject } from "cloudflare:workers";
import { cleanText, hasLink } from "./chat-text";

/** What the worker has already established about a connecting socket. */
export type RoomConnect = { sid: string; person: RoomPerson; canPost: boolean; hidden: boolean };

/** Internal header carrying a `RoomConnect` from the worker to this object. */
export const ROOM_CONNECT_HEADER = "X-Jamful-Room";

/** Everything about a socket lives in its attachment, so it survives hibernation. */
type Attachment = RoomConnect & {
  room: number;
  since: number;
  /** Times of this socket's recent messages, for the rate limit. */
  sent: number[];
  /** Already dealt with: it no longer counts, though the runtime may still list it. */
  gone?: boolean;
};

type Lease = { sid: string; person: string; username: string | null; room: number; expires_at: number };
type Seat = { room: number; username: string | null };

const MAX_SOCKETS_PER_PERSON = 5;
const ALARM_MIN_MS = 60 * 60_000;
/** Longer frames are refused. A full message, fully `\u` escaped, fits. */
const MAX_FRAME_LENGTH = 4096;
/** Nothing honest is this long, so the socket is closed too. */
const ABSURD_FRAME_LENGTH = 16_384;

/**
 * One per game (see `gameKey`). Splits the game's visitors into rooms of
 * `ROOM_SIZE`. A person is in a room while they have an unexpired lease there or
 * an open socket that is not hidden.
 *
 * Cost shapes the storage: a lease renewal is one row written, a message is one
 * row written (a ring of `CHAT_HISTORY` slots per room), pings never wake the
 * object, and no table has a secondary index.
 */
export class RoomDO extends DurableObject<Env> {
  private prepared = false;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair(ROOM_PING, ROOM_PONG));
  }

  // ---- Leases ----------------------------------------------------------------

  async arrive(input: { sid: string; person: RoomPerson }): Promise<void> {
    await this.prepare();
    const { sid, person } = input;
    const now = Date.now();
    const lease = this.lease(sid);
    // The common case: nothing to announce, so one row and done.
    if (lease && lease.person === person.id && lease.username === person.username && !this.hasExpired(now)) {
      this.ctx.storage.sql.exec(`UPDATE leases SET expires_at = ? WHERE sid = ?`, now + PRESENCE_LEASE_MS, sid);
      return;
    }
    this.change(() => {
      this.prune(now);
      const room = this.place(person.id, sid);
      this.supersede(sid, person.id);
      this.ctx.storage.sql.exec(
        `INSERT INTO leases (sid, person, username, room, expires_at) VALUES (?, ?, ?, ?, ?)
        ON CONFLICT (sid) DO UPDATE SET person = excluded.person, username = excluded.username,
          room = excluded.room, expires_at = excluded.expires_at`,
        sid,
        person.id,
        person.username,
        room,
        now + PRESENCE_LEASE_MS,
      );
    });
  }

  async leave(sid: string): Promise<void> {
    await this.prepare();
    this.change(() => {
      this.prune(Date.now());
      this.ctx.storage.sql.exec(`DELETE FROM leases WHERE sid = ?`, sid);
    });
  }

  /** Ends everything a deleted account had here. */
  async remove(personId: string): Promise<void> {
    await this.prepare();
    this.change(() => {
      this.prune(Date.now());
      this.ctx.storage.sql.exec(`DELETE FROM leases WHERE person = ?`, personId);
      this.ctx.storage.sql.exec(`DELETE FROM messages WHERE user_id = ?`, personId);
      for (const [ws, attachment] of this.sockets()) {
        if (attachment.person.id === personId) this.drop(ws, attachment, 4001, "account removed");
      }
    });
  }

  // ---- Sockets ---------------------------------------------------------------

  /** WebSocket upgrade. Only the worker can reach this, after checking credentials. */
  async fetch(request: Request): Promise<Response> {
    const header = request.headers.get(ROOM_CONNECT_HEADER);
    if (!header) return new Response(null, { status: 400 });
    const join = JSON.parse(decodeURIComponent(header)) as RoomConnect;
    const { sid, person, canPost, hidden } = join;
    await this.prepare();

    const { 0: client, 1: server } = new WebSocketPair();
    const now = Date.now();
    let room = 0;
    this.change(() => {
      this.prune(now);
      room = this.place(person.id, sid);
      // A hidden socket only reads: it never changes who appears.
      if (!hidden) {
        this.supersede(sid, person.id);
        this.ctx.storage.sql.exec(
          `UPDATE leases SET person = ?, username = ?, room = ? WHERE sid = ? AND person <> ?`,
          person.id,
          person.username,
          room,
          sid,
          person.id,
        );
      }
      const mine = this.sockets()
        .filter(([, a]) => a.person.id === person.id)
        .sort(([, a], [, b]) => a.since - b.since);
      for (const [ws, attachment] of mine.slice(0, Math.max(0, mine.length - MAX_SOCKETS_PER_PERSON + 1))) {
        this.drop(ws, attachment, 4002, "too many connections");
      }
      this.ctx.acceptWebSocket(server);
      server.serializeAttachment({
        sid,
        person,
        canPost,
        hidden,
        room,
        since: now,
        sent: [],
      } satisfies Attachment);
    }, { newSocket: server });

    const people: RoomPerson[] = [...this.present()]
      .filter(([, seat]) => seat.room === room)
      .map(([id, seat]) => ({ id, username: seat.username }));
    this.send(server, {
      type: "hello",
      you: person.id,
      people,
      messages: this.history(room, now),
      can_post: canPost,
    });
    return new Response(null, {
      status: 101,
      webSocket: client,
      headers: { "Sec-WebSocket-Protocol": ROOM_PROTOCOL },
    });
  }

  async webSocketMessage(ws: WebSocket, frame: string | ArrayBuffer): Promise<void> {
    const attachment = this.attachment(ws);
    if (!attachment || attachment.gone) return;
    await this.prepare();
    this.change(() => this.prune(Date.now()));

    const size = typeof frame === "string" ? frame.length : frame.byteLength;
    if (size > ABSURD_FRAME_LENGTH) {
      this.fail(ws, "invalid_request");
      this.change(() => this.drop(ws, attachment, 1009, "message too big"));
      return;
    }
    let text: string | null = null;
    if (typeof frame === "string" && size <= MAX_FRAME_LENGTH) {
      try {
        const event = JSON.parse(frame) as { type?: unknown; text?: unknown } | null;
        if (event?.type === "say" && typeof event.text === "string") text = cleanText(event.text);
      } catch {
        // Not JSON.
      }
    }
    if (text === null) return this.fail(ws, "invalid_request");
    if (!attachment.canPost) return this.fail(ws, "verification_required");
    if (!text || [...text].length > CHAT_MAX_LENGTH) return this.fail(ws, "invalid_request");
    if (hasLink(text)) return this.fail(ws, "no_links");
    await this.say(ws, text);
  }

  async webSocketClose(ws: WebSocket, code: number): Promise<void> {
    await this.closed(ws);
    // Completes the closing handshake. 1005 and 1006 can't be sent.
    try {
      ws.close(code === 1005 || code === 1006 ? 1000 : code);
    } catch {
      // Already closed.
    }
  }

  async webSocketError(ws: WebSocket): Promise<void> {
    await this.closed(ws);
  }

  /**
   * Set whenever there may be something stored. Drops what has expired, and
   * everything once nothing is left, so an abandoned game costs no storage.
   */
  async alarm(): Promise<void> {
    await this.prepare();
    const now = Date.now();
    this.change(() => this.prune(now));
    this.ctx.storage.sql.exec(`DELETE FROM messages WHERE at <= ?`, now - CHAT_TTL_MS);
    const { leases, oldest } = this.ctx.storage.sql
      .exec<{ leases: number; oldest: number | null }>(
        `SELECT (SELECT COUNT(*) FROM leases) AS leases, (SELECT MIN(at) FROM messages) AS oldest`,
      )
      .one();
    if (leases === 0 && oldest === null) {
      await this.ctx.storage.deleteAlarm();
      await this.ctx.storage.deleteAll();
      this.prepared = false;
    } else {
      // When the oldest message runs out, but hourly at most.
      await this.ctx.storage.setAlarm(Math.max((oldest ?? now) + CHAT_TTL_MS, now + ALARM_MIN_MS));
    }
  }

  // ---- Internals -------------------------------------------------------------

  /** Tables and the cleanup alarm, checked once each time the object wakes. */
  private async prepare(): Promise<void> {
    if (this.prepared) return;
    this.ctx.storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS leases (
        sid TEXT PRIMARY KEY, person TEXT NOT NULL, username TEXT, room INTEGER NOT NULL, expires_at INTEGER NOT NULL
      ) WITHOUT ROWID`,
    );
    this.ctx.storage.sql.exec(
      `CREATE TABLE IF NOT EXISTS messages (
        room INTEGER NOT NULL, slot INTEGER NOT NULL, seq INTEGER NOT NULL, id TEXT NOT NULL,
        user_id TEXT NOT NULL, username TEXT NOT NULL, text TEXT NOT NULL, at INTEGER NOT NULL,
        PRIMARY KEY (room, slot)
      ) WITHOUT ROWID`,
    );
    if ((await this.ctx.storage.getAlarm()) === null) {
      await this.ctx.storage.setAlarm(Date.now() + CHAT_TTL_MS);
    }
    this.prepared = true;
  }

  private async say(ws: WebSocket, text: string): Promise<void> {
    const before = this.attachment(ws)!;
    if (this.recentFromSockets(before.person.id, Date.now()) >= CHAT_BURST) return this.fail(ws, "too_fast");

    // The account may have been deleted or renamed since the socket opened.
    const user = await this.env.JAMFUL_D1.prepare(`SELECT username FROM users WHERE id = ?`)
      .bind(before.person.id)
      .first<{ username: string }>();
    if (!user) return this.remove(before.person.id);

    // Nothing below awaits, so two messages can't both take the last place.
    const attachment = this.attachment(ws);
    if (!attachment || attachment.gone) return;
    const { room, person } = attachment;
    const now = Date.now();
    const stored = this.ctx.storage.sql
      .exec<{ seq: number; user_id: string; at: number }>(`SELECT seq, user_id, at FROM messages WHERE room = ?`, room)
      .toArray();
    // Open sockets remember what they sent. The history also catches a reconnect.
    const inHistory = stored.filter((m) => m.user_id === person.id && m.at > now - CHAT_WINDOW_MS).length;
    if (Math.max(inHistory, this.recentFromSockets(person.id, now)) >= CHAT_BURST) return this.fail(ws, "too_fast");

    const seq = stored.reduce((max, m) => Math.max(max, m.seq), 0) + 1;
    const message: RoomMessage = {
      id: crypto.randomUUID(),
      user_id: person.id,
      username: user.username,
      text,
      at: now,
    };
    attachment.sent = [...attachment.sent.filter((at) => at > now - CHAT_WINDOW_MS), now].slice(-CHAT_BURST);
    ws.serializeAttachment(attachment);
    this.ctx.storage.sql.exec(
      `INSERT INTO messages (room, slot, seq, id, user_id, username, text, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (room, slot) DO UPDATE SET seq = excluded.seq, id = excluded.id, user_id = excluded.user_id,
        username = excluded.username, text = excluded.text, at = excluded.at`,
      room,
      seq % CHAT_HISTORY,
      seq,
      message.id,
      message.user_id,
      message.username,
      message.text,
      message.at,
    );
    this.broadcast(room, { type: "say", message });
  }

  private recentFromSockets(personId: string, now: number): number {
    return this.sockets()
      .filter(([, a]) => a.person.id === personId)
      .reduce((sum, [, a]) => sum + a.sent.filter((at) => at > now - CHAT_WINDOW_MS).length, 0);
  }

  private history(room: number, now: number): RoomMessage[] {
    return this.ctx.storage.sql
      .exec<RoomMessage>(
        `SELECT id, user_id, username, text, at FROM messages WHERE room = ? AND at > ? ORDER BY seq`,
        room,
        now - CHAT_TTL_MS,
      )
      .toArray();
  }

  private async closed(ws: WebSocket): Promise<void> {
    const attachment = this.attachment(ws);
    if (!attachment || attachment.gone) return;
    await this.prepare();
    this.change(
      () => {
        this.prune(Date.now());
        attachment.gone = true;
        ws.serializeAttachment(attachment);
      },
      { departing: attachment },
    );
  }

  private lease(sid: string): Lease | undefined {
    return this.ctx.storage.sql.exec<Lease>(`SELECT * FROM leases WHERE sid = ?`, sid).toArray()[0];
  }

  private hasExpired(now: number): boolean {
    return this.ctx.storage.sql.exec(`SELECT 1 FROM leases WHERE expires_at <= ? LIMIT 1`, now).toArray().length > 0;
  }

  /** Only call inside `change`, which announces who this removed. */
  private prune(now: number): void {
    this.ctx.storage.sql.exec(`DELETE FROM leases WHERE expires_at <= ?`, now);
  }

  private attachment(ws: WebSocket): Attachment | null {
    return ws.deserializeAttachment() as Attachment | null;
  }

  private sockets(): [WebSocket, Attachment][] {
    const out: [WebSocket, Attachment][] = [];
    for (const ws of this.ctx.getWebSockets()) {
      const attachment = this.attachment(ws);
      if (attachment && !attachment.gone) out.push([ws, attachment]);
    }
    return out;
  }

  /** Who appears, by person id, optionally leaving out one visit's lease and sockets. */
  private present(skipSid?: string): Map<string, Seat> {
    const people = new Map<string, Seat>();
    for (const lease of this.ctx.storage.sql.exec<Lease>(`SELECT * FROM leases`)) {
      if (lease.sid !== skipSid) people.set(lease.person, { room: lease.room, username: lease.username });
    }
    for (const [, a] of this.sockets()) {
      if (!a.hidden && a.sid !== skipSid) people.set(a.person.id, { room: a.room, username: a.person.username });
    }
    return people;
  }

  /**
   * The room for this person: the one they are in, else the one this visit was
   * in (hidden, or before signing in) if it has space, else the first with space.
   */
  private place(personId: string, sid: string): number {
    const current = this.present().get(personId);
    if (current) return current.room;
    const counts = new Map<number, number>();
    for (const { room } of this.present(sid).values()) counts.set(room, (counts.get(room) ?? 0) + 1);
    const hasSpace = (room: number) => (counts.get(room) ?? 0) < ROOM_SIZE;
    const previous =
      this.lease(sid)?.room ?? this.sockets().find(([, a]) => a.sid === sid || a.person.id === personId)?.[1].room;
    if (previous !== undefined && hasSpace(previous)) return previous;
    let room = 0;
    while (!hasSpace(room)) room += 1;
    return room;
  }

  /**
   * The same visit now belongs to someone else (signed in or out), so its
   * visible sockets under the old identity are closed to reconnect.
   */
  private supersede(sid: string, personId: string): void {
    for (const [ws, attachment] of this.sockets()) {
      if (!attachment.hidden && attachment.sid === sid && attachment.person.id !== personId) {
        this.drop(ws, attachment, 4001, "identity changed");
      }
    }
  }

  private drop(ws: WebSocket, attachment: Attachment, code: number, reason: string): void {
    attachment.gone = true;
    ws.serializeAttachment(attachment);
    try {
      ws.close(code, reason);
    } catch {
      // Already closed.
    }
  }

  /**
   * Runs a mutation and tells each room who it lost or gained. `departing` is a
   * closing socket, which the runtime no longer lists but who still counts until
   * now. `newSocket` hears nothing: its `hello` says it all.
   */
  private change(mutate: () => void, options: { newSocket?: WebSocket; departing?: Attachment } = {}): void {
    const { newSocket, departing } = options;
    const before = this.present();
    if (departing && !departing.hidden && !before.has(departing.person.id)) {
      before.set(departing.person.id, { room: departing.room, username: departing.person.username });
    }
    mutate();
    const after = this.present();
    for (const [id, seat] of before) {
      if (after.get(id)?.room !== seat.room) this.broadcast(seat.room, { type: "leave", id }, newSocket);
    }
    for (const [id, seat] of after) {
      if (before.get(id)?.room !== seat.room) {
        this.broadcast(seat.room, { type: "join", person: { id, username: seat.username } }, newSocket);
      }
    }
  }

  private broadcast(room: number, event: RoomServerEvent, except?: WebSocket): void {
    for (const [ws, attachment] of this.sockets()) {
      if (attachment.room === room && ws !== except) this.send(ws, event);
    }
  }

  private send(ws: WebSocket, event: RoomServerEvent): void {
    try {
      ws.send(JSON.stringify(event));
    } catch {
      // Closing. Its close event will tidy up.
    }
  }

  private fail(ws: WebSocket, error: RoomErrorCode): void {
    this.send(ws, { type: "error", error });
  }
}
