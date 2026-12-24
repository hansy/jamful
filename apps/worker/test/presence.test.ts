import {
  CHAT_BURST,
  PRESENCE_LEASE_MS,
  ROOM_SIZE,
  type FeedResponse,
  type RoomServerEvent,
} from "@jamful/shared";
import { SELF, runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { afterAll, describe, expect, it } from "vitest";
import { gameKey } from "../src/room-key";
import { BASE, api, befriend, env, freshIp, newUser, verifyEmail, type TestUser } from "./helpers";

type Event<T extends RoomServerEvent["type"]> = Extract<RoomServerEvent, { type: T }>;

/** Every frame any socket received, checked at the end for leaked visit ids. */
const frames: string[] = [];
const sids: string[] = [];

function newSid(): string {
  const sid = crypto.randomUUID();
  sids.push(sid);
  return sid;
}

let games = 0;
const newGame = () => `https://example.com/room-${++games}`;

const roomStub = (url: string) => env.ROOM.get(env.ROOM.idFromName(gameKey(url)));
const pause = () => new Promise((resolve) => setTimeout(resolve, 150));

async function upgrade(
  url: string,
  options: { sid?: string; token?: string; hidden?: boolean; origin?: string; base?: string; ip?: string } = {},
) {
  const protocols = ["jamful", `sid.${options.sid ?? newSid()}`];
  if (options.token) protocols.push(`jwt.${options.token}`);
  if (options.hidden) protocols.push("hidden");
  const headers: Record<string, string> = {
    Upgrade: "websocket",
    "Sec-WebSocket-Protocol": protocols.join(", "),
    "CF-Connecting-IP": options.ip ?? freshIp(),
  };
  if (options.origin) headers.Origin = options.origin;
  return SELF.fetch(`${options.base ?? BASE}/v2/room?url=${encodeURIComponent(url)}`, { headers });
}

async function connect(url: string, options: Parameters<typeof upgrade>[1] = {}) {
  const response = await upgrade(url, options);
  expect(response.status).toBe(101);
  expect(response.headers.get("Sec-WebSocket-Protocol")).toBe("jamful");
  const ws = response.webSocket!;
  const inbox: RoomServerEvent[] = [];
  const pongs: string[] = [];
  ws.accept();
  ws.addEventListener("message", (message) => {
    const data = message.data as string;
    frames.push(data);
    if (data === "pong") pongs.push(data);
    else inbox.push(JSON.parse(data) as RoomServerEvent);
  });

  async function next<T extends RoomServerEvent["type"]>(type: T): Promise<Event<T>> {
    const deadline = Date.now() + 5000;
    for (;;) {
      const index = inbox.findIndex((event) => event.type === type);
      if (index >= 0) return inbox.splice(index, 1)[0] as Event<T>;
      if (Date.now() > deadline) throw new Error(`no ${type} event`);
      await new Promise((resolve) => setTimeout(resolve, 10));
    }
  }

  const hello = await next("hello");
  return {
    ws,
    inbox,
    pongs,
    hello,
    next,
    say: (text: string) => ws.send(JSON.stringify({ type: "say", text })),
    close: async () => {
      ws.close(1000);
      await pause();
    },
  };
}

async function arrive(url: string, sid: string, options: { token?: string; share?: boolean; title?: string } = {}) {
  const res = await api("POST", "/v2/presence", {
    token: options.token,
    body: { url, sid, share: options.share, title: options.title },
  });
  expect(res.status).toBe(200);
}

async function stop(url: string, sid: string, token?: string) {
  expect((await api("POST", "/v2/presence/stop", { token, body: { url, sid } })).status).toBe(200);
}

/** Who a newcomer finds. A hidden look, so it changes nothing. */
async function peopleIn(url: string) {
  const look = await connect(url, { hidden: true });
  const ids = look.hello.people.map((p) => p.id);
  await look.close();
  return ids;
}

async function verified(): Promise<TestUser> {
  const user = await newUser();
  await verifyEmail(user);
  return user;
}

afterAll(() => {
  const all = frames.join("\n");
  expect(frames.length).toBeGreaterThan(0);
  for (const sid of sids) expect(all).not.toContain(sid);
});

describe("rooms", () => {
  it("two people see each other and chat", async () => {
    const url = newGame();
    const user = await verified();
    const a = await connect(url, { token: user.token });
    expect(a.hello.you).toBe(user.id);
    expect(a.hello.can_post).toBe(true);
    expect(a.hello.people).toEqual([{ id: user.id, username: user.me.username }]);

    const b = await connect(`${url}/?ref=1#x`);
    expect(b.hello.you).toMatch(/^[0-9a-f]{16}$/);
    expect(b.hello.people.map((p) => p.id).sort()).toEqual([user.id, b.hello.you].sort());
    expect((await a.next("join")).person).toEqual({ id: b.hello.you, username: null });

    a.say("  hello\n\n  \u202Ethere\u200B 👨‍👩‍👧  ");
    const said = await b.next("say");
    expect(said.message).toMatchObject({ user_id: user.id, username: user.me.username, text: "hello there 👨‍👩‍👧" });
    expect((await a.next("say")).message).toEqual(said.message);
    expect((await connect(url)).hello.messages).toEqual([said.message]);

    a.ws.send("ping");
    await pause();
    expect(a.pongs).toEqual(["pong"]);

    await b.close();
    expect((await a.next("leave")).id).toBe(b.hello.you);
  });

  it("puts the 26th person in a second room", async () => {
    const url = newGame();
    const first = newSid();
    await arrive(url, first);
    for (let i = 1; i < ROOM_SIZE; i += 1) await arrive(url, newSid());
    const extra = newSid();
    await arrive(url, extra);
    const late = await connect(url, { sid: extra });
    expect(late.hello.people.map((p) => p.id)).toEqual([late.hello.you]);
    const early = await connect(url, { sid: first });
    expect(early.hello.people).toHaveLength(ROOM_SIZE);
    // Freeing a place moves nobody.
    await stop(url, newSid());
    await early.close();
    await stop(url, first);
    await arrive(url, extra);
    expect((await connect(url, { sid: extra })).hello.people).toHaveLength(1);
  });

  it("signed-out and unverified people read but cannot post", async () => {
    const url = newGame();
    const anon = await newUser();
    for (const socket of [await connect(url), await connect(url, { token: anon.token }), await connect(url, { token: "junk" })]) {
      expect(socket.hello.can_post).toBe(false);
      socket.say("hi");
      expect((await socket.next("error")).error).toBe("verification_required");
    }
  });

  it("rejects links and junk, then limits how fast someone talks", async () => {
    const url = newGame();
    const user = await verified();
    const a = await connect(url, { token: user.token });
    for (const text of ["http://x.y", "go to www.foo", "foo.com", "foo.com/x", "discord.gg/abc", "bit.ly/1", "x.zz/y", "1.2.3.4"]) {
      a.say(text);
      expect((await a.next("error")).error, text).toBe("no_links");
    }
    for (const frame of ["nope", JSON.stringify({ type: "say", text: " \u200B " }), JSON.stringify({ type: "say", text: "x".repeat(201) })]) {
      a.ws.send(frame);
      expect((await a.next("error")).error).toBe("invalid_request");
    }
    const fine = ["gg.wp", "3.5 stars", "ok...so", "nice.game", "x".repeat(200)];
    expect(fine).toHaveLength(CHAT_BURST);
    for (const text of fine) {
      a.say(text);
      expect((await a.next("say")).message.text).toBe(text);
    }
    a.say("one more");
    expect((await a.next("error")).error).toBe("too_fast");
    // Reconnecting does not reset the limit.
    await a.close();
    const again = await connect(url, { token: user.token });
    again.say("one more");
    expect((await again.next("error")).error).toBe("too_fast");
    again.ws.send("x".repeat(20_000));
    expect((await again.next("error")).error).toBe("invalid_request");
  });

  it("a lease keeps someone present after their socket closes, until stopped or lapsed", async () => {
    const url = newGame();
    const sid = newSid();
    await arrive(url, sid);
    const watcher = await connect(url, { hidden: true });
    const id = watcher.hello.people[0]!.id;
    const own = await connect(url, { sid });
    await own.close();
    await arrive(url, sid);
    expect(watcher.inbox).toEqual([]);
    expect(await peopleIn(url)).toEqual([id]);

    await stop(url, sid);
    expect((await watcher.next("leave")).id).toBe(id);
    expect(await peopleIn(url)).toEqual([]);

    const lapsing = newSid();
    await arrive(url, lapsing);
    const joined = (await watcher.next("join")).person.id;
    await runInDurableObject(roomStub(url), async (_instance, state) => {
      const { expires_at } = state.storage.sql.exec<{ expires_at: number }>("SELECT expires_at FROM leases").one();
      expect(expires_at).toBeGreaterThan(Date.now() + PRESENCE_LEASE_MS - 60_000);
      state.storage.sql.exec("UPDATE leases SET expires_at = 1");
    });
    await arrive(url, newSid());
    expect((await watcher.next("leave")).id).toBe(joined);
  });

  it("hidden sockets never appear", async () => {
    const url = newGame();
    const seen = await connect(url);
    const user = await verified();
    const hidden = await connect(url, { token: user.token, hidden: true });
    expect(hidden.hello.people.map((p) => p.id)).toEqual([seen.hello.you]);
    hidden.say("boo");
    expect((await seen.next("say")).message.username).toBe(user.me.username);
    await hidden.close();
    expect(seen.inbox).toEqual([]);
  });

  it("replaces the visitor when the same visit signs in", async () => {
    const url = newGame();
    const user = await newUser();
    const watcher = await connect(url, { hidden: true });
    const sid = newSid();
    await arrive(url, sid);
    const visitor = (await watcher.next("join")).person.id;
    await arrive(url, sid, { token: user.token });
    expect((await watcher.next("leave")).id).toBe(visitor);
    expect((await watcher.next("join")).person).toEqual({ id: user.id, username: user.me.username });
  });

  it("empties its storage once nothing is left", async () => {
    const url = newGame();
    const sid = newSid();
    await arrive(url, sid);
    await stop(url, sid);
    expect(await runDurableObjectAlarm(roomStub(url))).toBe(true);
    await runInDurableObject(roomStub(url), async (_instance, state) => {
      expect(state.storage.sql.exec("SELECT name FROM sqlite_master WHERE name IN ('leases', 'messages')").toArray()).toEqual([]);
      expect(await state.storage.getAlarm()).toBeNull();
    });
    expect(await peopleIn(url)).toEqual([]);
  });
});

describe("presence requests", () => {
  const rows = async (userId: string) =>
    (await env.JAMFUL_D1.prepare("SELECT * FROM presence_current WHERE user_id = ?").bind(userId).all()).results;

  it("friends see only shared presence", async () => {
    const player = await newUser();
    const friend = await newUser();
    await befriend(player, friend);
    const feed = async () => {
      const { body } = await api<FeedResponse>("GET", "/v2/feed", { token: friend.token });
      frames.push(JSON.stringify(body));
      return body.entries;
    };
    const sid = newSid();

    await arrive("https://example.com/quiet", sid, { token: player.token });
    expect(await feed()).toEqual([]);

    await arrive("https://Example.com/Game/?q=secret", sid, { token: player.token, share: true, title: "Cool\u0000 Game" });
    const [entry] = await feed();
    expect(entry).toMatchObject({
      join_url: null,
      game: { url: "https://example.com/Game", name: "Cool Game", icon_url: null },
    });

    await arrive("https://example.com/Game", sid, { token: player.token });
    expect(await feed()).toEqual([]);

    await arrive("https://example.com/Game", sid, { token: player.token, share: true });
    await stop("https://example.com/Game", newSid(), player.token);
    expect(await feed()).toHaveLength(1);
    await env.JAMFUL_D1.prepare("UPDATE presence_current SET last_seen_at = ? WHERE user_id = ?")
      .bind(Date.now() - PRESENCE_LEASE_MS, player.id)
      .run();
    expect(await feed()).toEqual([]);
    await stop("https://example.com/Game", sid, player.token);
    expect(await rows(player.id)).toEqual([]);
  });

  it("validates the body, the token, the host and the origin", async () => {
    const url = "https://example.com/v";
    const sid = newSid();
    const post = (body: unknown, extra: Parameters<typeof api>[2] = {}) => api("POST", "/v2/presence", { body, ...extra });
    for (const body of [{}, { url }, { url, sid: "short" }, { url: "http://example.com", sid }]) {
      expect((await post(body)).status).toBe(400);
    }
    expect((await post({ url, sid }, { token: "junk" })).status).toBe(401);
    for (const host of ["http://localhost:5173/g", "https://10.0.0.1/g", "https://nas.local/g", "https://intranet/g"]) {
      expect((await post({ url: host, sid }, { base: "https://api.jamful.social" })).status, host).toBe(400);
    }
    expect((await upgrade(url, { origin: "https://evil.com" })).status).toBe(403);
    expect((await upgrade(url, { origin: "chrome-extension://abc" })).status).toBe(101);
  });

  it("limits requests per IP", async () => {
    const ip = freshIp();
    let status = 200;
    for (let i = 0; i < 260 && status === 200; i += 1) {
      status = (await api("POST", "/v2/presence/stop", { ip, body: {} })).status === 429 ? 429 : 200;
    }
    expect(status).toBe(429);
  });

  it("deleting an account ends its presence", async () => {
    const url = newGame();
    const player = await newUser();
    const watcher = await connect(url, { hidden: true });
    await arrive(url, newSid(), { token: player.token, share: true });
    await watcher.next("join");
    expect((await api("DELETE", "/v2/me", { token: player.token })).status).toBe(200);
    expect((await watcher.next("leave")).id).toBe(player.id);
    expect(await rows(player.id)).toEqual([]);
  });

  it("stores reports from accounts about other people", async () => {
    const reporter = await newUser();
    const other = await newUser();
    const report = (body: unknown, token?: string) => api("POST", "/v2/reports", { token, body });
    const url = "https://example.com/r";
    expect((await report({ user_id: other.id, url })).status).toBe(401);
    expect((await report({ user_id: reporter.id, url }, reporter.token)).status).toBe(400);
    expect((await report({ user_id: "usr_nobody", url }, reporter.token)).body.error).toBe("user_not_found");
    expect((await report({ user_id: other.id, url, text: "rude" }, reporter.token)).status).toBe(200);
    const stored = await env.JAMFUL_D1.prepare("SELECT reporter_id, reported_id, game_url, text FROM reports").all();
    expect(stored.results).toEqual([{ reporter_id: reporter.id, reported_id: other.id, game_url: url, text: "rude" }]);
  });
});
