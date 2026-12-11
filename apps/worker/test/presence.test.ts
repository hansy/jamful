import type { FeedResponse } from "@jamful/shared";
import { runDurableObjectAlarm, runInDurableObject } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { api, befriend, env, newUser, type TestUser } from "./helpers";

async function waitFor<T>(fn: () => Promise<T | null | undefined | false>, timeoutMs = 10_000): Promise<T> {
  const deadline = Date.now() + timeoutMs;
  for (;;) {
    const value = await fn();
    if (value) return value;
    if (Date.now() > deadline) throw new Error("timed out waiting");
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
}

async function feed(user: TestUser): Promise<FeedResponse> {
  const res = await api<FeedResponse>("GET", "/v2/feed", { token: user.token });
  expect(res.status).toBe(200);
  return res.body;
}

async function presenceRow(userId: string) {
  return env.JAMFUL_D1.prepare("SELECT * FROM presence_current WHERE user_id = ?").bind(userId).first<{
    session_id: string;
    url: string;
    title: string | null;
    join_url: string | null;
  }>();
}

describe("presence routes and feed", () => {
  it("rejects bad heartbeat bodies", async () => {
    const user = await newUser();
    for (const body of [{}, { url: "" }, { url: "http://example.com" }, { url: 5 }]) {
      const res = await api("POST", "/v2/presence/heartbeat", { token: user.token, body });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("invalid_request");
    }
    expect((await api("POST", "/v2/presence/heartbeat", { body: { url: "https://example.com" } })).status).toBe(401);
  });

  it("accepts https only, plus http://localhost and 127.0.0.1 in dev", async () => {
    const user = await newUser();
    const beat = (url: unknown) => api("POST", "/v2/presence/heartbeat", { token: user.token, body: { url } });
    for (const url of ["http://example.com/g", "ftp://example.com", "javascript:alert(1)", "chrome://newtab",
      "not a url", "file:///etc/passwd", "http://10.0.0.1/game", "data:text/html,hi"]) {
      const res = await beat(url);
      expect(res.status, url).toBe(400);
      expect(res.body.error, url).toBe("invalid_request");
    }
    for (const url of ["https://example.com", "http://localhost:5173/game?x", "http://127.0.0.1/game"]) {
      expect((await beat(url)).status, url).toBe(200);
    }
  });

  it("caps the normalized URL at 512 characters, ignoring the dropped query", async () => {
    const user = await newUser();
    const base = "https://example.com/";
    const beat = (url: string) => api("POST", "/v2/presence/heartbeat", { token: user.token, body: { url } });
    expect((await beat(base + "a".repeat(512 - base.length))).status).toBe(200);
    expect((await beat(base + "a".repeat(512 - base.length + 1))).status).toBe(400);
    expect((await beat(`${base}game?${"q".repeat(2000)}`)).status).toBe(200);
  });

  it("stores origin + path only and sanitizes title and join_url", async () => {
    const player = await newUser();
    const res = await api("POST", "/v2/presence/heartbeat", {
      token: player.token,
      body: {
        url: "https://user:pw@Example.COM:443/Games/Snake//?token=secret#frag",
        title: `  My\u0000 Game\n\t${"x".repeat(300)}`,
        join_url: `https://example.com/${"j".repeat(1100)}`,
      },
    });
    expect(res.status).toBe(200);
    const row = await waitFor(() => presenceRow(player.id));
    expect(row.url).toBe("https://example.com/Games/Snake");
    expect(row.title!.startsWith("My Game x")).toBe(true);
    expect(Array.from(row.title!).length).toBe(120);
    expect(row.join_url).toBeNull();
    const dump = JSON.stringify(await env.JAMFUL_D1.prepare("SELECT * FROM presence_current WHERE user_id = ?").bind(player.id).all());
    expect(dump).not.toContain("secret");
    expect(dump).not.toContain("pw@");
  });

  it("drops javascript: and cross-origin join URLs", async () => {
    const player = await newUser();
    await api("POST", "/v2/presence/heartbeat", {
      token: player.token,
      body: { url: "https://example.net/g", join_url: "javascript:alert(1)" },
    });
    const row = await waitFor(() => presenceRow(player.id));
    expect(row.join_url).toBeNull();
  });

  it("allows http://localhost only on a local dev host", async () => {
    const user = await newUser();
    const local = await api("POST", "/v2/presence/heartbeat", { token: user.token, body: { url: "http://localhost:5173/g" } });
    expect(local.status).toBe(200);
    const prod = await api("POST", "/v2/presence/heartbeat", {
      token: user.token,
      body: { url: "http://localhost:5173/g" },
      base: "https://api.jamful.social",
    });
    expect(prod.status).toBe(400);
  });

  it("heartbeat flows through the queue into the friends-only feed", async () => {
    const player = await newUser();
    const friend = await newUser();
    const stranger = await newUser();
    await befriend(player, friend);

    const res = await api("POST", "/v2/presence/heartbeat", {
      token: player.token,
      body: { url: "https://Example.com/Game/?session=secret#x", title: "Cool\u0000 Game", join_url: "https://evil.com/x" },
    });
    expect(res.body).toEqual({ ok: true });

    const row = await waitFor(() => presenceRow(player.id));
    expect(row.url).toBe("https://example.com/Game");
    expect(row.title).toBe("Cool Game");
    expect(row.join_url).toBeNull();

    const friendFeed = await feed(friend);
    expect(friendFeed.entries).toHaveLength(1);
    const entry = friendFeed.entries[0]!;
    expect(entry.friend).toEqual({ id: player.id, username: player.me.username, avatar_url: null, x_username: null });
    expect(entry.game).toEqual({ url: "https://example.com/Game", name: "Cool Game", icon_url: null });
    expect(entry.join_url).toBeNull();
    expect(entry.session_id).toBe(row.session_id);
    expect(typeof entry.started_at).toBe("number");

    expect((await feed(stranger)).entries).toEqual([]);
    expect((await feed(player)).entries).toEqual([]);

    // Pending requests are not friends either.
    const requester = await newUser();
    await api("POST", "/v2/friends/requests", { token: requester.token, body: { username: player.me.username } });
    expect((await feed(requester)).entries).toEqual([]);

    // Blocking hides presence immediately.
    await api("POST", "/v2/blocks", { token: player.token, body: { user_id: friend.id } });
    expect((await feed(friend)).entries).toEqual([]);

    // Stop clears the row.
    expect((await api("POST", "/v2/presence/stop", { token: player.token })).body).toEqual({ ok: true });
    await waitFor(async () => !(await presenceRow(player.id)));
  });

  it("keeps a same-origin join_url and switches sessions on URL change", async () => {
    const player = await newUser();
    await api("POST", "/v2/presence/heartbeat", {
      token: player.token,
      body: { url: "https://beatbackgame.com/", join_url: "https://beatbackgame.com/join?room=7" },
    });
    const first = await waitFor(() => presenceRow(player.id));
    expect(first.join_url).toBe("https://beatbackgame.com/join?room=7");
    expect(first.url).toBe("https://beatbackgame.com");

    await api("POST", "/v2/presence/heartbeat", { token: player.token, body: { url: "https://example.org/other" } });
    const second = await waitFor(async () => {
      const row = await presenceRow(player.id);
      return row && row.url === "https://example.org/other" ? row : null;
    });
    expect(second.session_id).not.toBe(first.session_id);
  });

  it("keeps one session per URL and expires it when heartbeats stop", async () => {
    const player = await newUser();
    const friend = await newUser();
    await befriend(player, friend);
    const beat = () => api("POST", "/v2/presence/heartbeat", { token: player.token, body: { url: "https://example.com/a" } });
    await beat();
    const first = await waitFor(async () => (await feed(friend)).entries[0]);
    await beat();
    expect((await feed(friend)).entries.map((e) => e.session_id)).toEqual([first.session_id]);

    // Simulate the 2-minute expiry window passing, then let the expiry alarm fire.
    const stub = env.USER_PRESENCE.get(env.USER_PRESENCE.idFromName(player.id));
    await runInDurableObject(stub, async (_instance, state) => {
      const blob = await state.storage.get<{ last_seen_at: number }>("session");
      await state.storage.put("session", { ...blob, last_seen_at: Date.now() - 10 * 60_000 });
    });
    expect(await runDurableObjectAlarm(stub)).toBe(true);
    await waitFor(async () => (await feed(friend)).entries.length === 0);
    expect(await presenceRow(player.id)).toBeNull();
  });

  it("a deleted account leaves no presence behind", async () => {
    const player = await newUser();
    await api("POST", "/v2/presence/heartbeat", { token: player.token, body: { url: "https://example.com/gone" } });
    expect((await api("DELETE", "/v2/me", { token: player.token })).body).toEqual({ ok: true });
    // Give any in-flight queue messages time to be delivered.
    await new Promise((resolve) => setTimeout(resolve, 3000));
    expect(await presenceRow(player.id)).toBeNull();
  });

  it("the feed ignores stale presence rows", async () => {
    const player = await newUser();
    const friend = await newUser();
    await befriend(player, friend);
    await env.JAMFUL_D1.prepare(
      `INSERT INTO presence_current (user_id, session_id, url, title, join_url, started_at, last_seen_at)
      VALUES (?, 'stale', 'https://example.com', NULL, NULL, 1, 1)`,
    ).bind(player.id).run();
    expect((await feed(friend)).entries).toEqual([]);
  });
});
