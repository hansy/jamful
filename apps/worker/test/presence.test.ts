import { PRESENCE_LEASE_MS, type FeedResponse } from "@jamful/shared";
import { describe, expect, it } from "vitest";
import { api, befriend, env, freshIp, anonymousUser, newUser, type TestUser } from "./helpers";

const newSid = () => crypto.randomUUID();

const curate = async (user: TestUser, url: string) => {
  await api("POST", "/v2/saved", { token: user.token, body: { games: [{ url, title: "G", saved_at: 1 }] } });
  await api("PUT", "/v2/saved/curated", { token: user.token, body: { url, curated: true } });
};
const arrive = (user: TestUser | null, body: unknown, base?: string) =>
  api("POST", "/v2/presence", { token: user?.token, body, base });
const stop = (user: TestUser, sid: string) => api("POST", "/v2/presence/stop", { token: user.token, body: { sid } });
const rows = async (userId: string) =>
  (await env.JAMFUL_D1.prepare("SELECT * FROM presence_current WHERE user_id = ?").bind(userId).all()).results;

describe("presence", () => {
  it("friends see the game until it is stopped or its lease lapses", async () => {
    const [player, friend] = [await newUser(), await newUser()];
    await befriend(player, friend);
    await curate(player, "https://example.com/Game");
    const feed = async () => (await api<FeedResponse>("GET", "/v2/feed", { token: friend.token })).body.entries;
    const sid = newSid();

    expect((await arrive(player, { url: "https://Example.com/Game/?q=secret", sid, title: "Cool\u0000 Game" })).status).toBe(200);
    const [entry] = await feed();
    expect(entry).toMatchObject({ join_url: null, game: { url: "https://example.com/Game", name: "Cool Game", cover: null } });
    expect(JSON.stringify(entry)).not.toContain(sid);

    await stop(player, newSid());
    expect(await feed()).toHaveLength(1);
    await env.JAMFUL_D1.prepare("UPDATE presence_current SET last_seen_at = ? WHERE user_id = ?")
      .bind(Date.now() - PRESENCE_LEASE_MS, player.id)
      .run();
    expect(await feed()).toEqual([]);
    expect((await stop(player, sid)).status).toBe(200);
    expect(await rows(player.id)).toEqual([]);
  });

  it("is only for curated games, whichever browser says so", async () => {
    const [player, friend] = [await newUser(), await newUser()];
    await befriend(player, friend);
    const feed = async () => (await api<FeedResponse>("GET", "/v2/feed", { token: friend.token })).body.entries;
    const url = "https://example.com/two-browsers";
    const body = { url, sid: newSid() };
    expect((await arrive(player, body)).status).toBe(404);
    expect(await feed()).toEqual([]);

    for (const undo of [
      () => api("PUT", "/v2/saved/curated", { token: player.token, body: { url, curated: false } }),
      () => api("POST", "/v2/saved/remove", { token: player.token, body: { urls: [url] } }),
    ]) {
      await curate(player, url);
      expect((await arrive(player, body)).status).toBe(200);
      expect(await feed()).toHaveLength(1);
      expect((await undo()).status).toBe(200);
      expect(await feed()).toEqual([]);
      expect((await arrive(player, body)).status).toBe(404);
    }
  });

  it("shows nothing while Hidden, whichever browser says so", async () => {
    const [player, friend] = [await newUser(), await newUser()];
    await befriend(player, friend);
    const feed = async () => (await api<FeedResponse>("GET", "/v2/feed", { token: friend.token })).body.entries;
    const hide = (hidden: unknown) => api("PUT", "/v2/me/hidden", { token: player.token, body: { hidden } });
    const body = { url: "https://example.com/hidden", sid: newSid() };
    await curate(player, body.url);
    expect((await arrive(player, body)).status).toBe(200);
    expect((await hide(true)).body.hidden).toBe(true);
    expect(await feed()).toEqual([]);
    expect((await arrive(player, body)).status).toBe(404);
    expect((await api("GET", "/v2/me", { token: player.token })).body.hidden).toBe(true);
    expect((await hide("no")).status).toBe(400);
    expect((await hide(false)).status).toBe(200);
    expect((await arrive(player, body)).status).toBe(200);
    expect(await feed()).toHaveLength(1);
  });

  it("is for accounts that signed up", async () => {
    const body = { url: "https://example.com/v", sid: newSid() };
    expect((await arrive(null, body)).status).toBe(401);
    expect((await api("POST", "/v2/presence", { token: "junk", body })).status).toBe(401);
    expect((await api("POST", "/v2/presence/stop", { body: { sid: body.sid } })).status).toBe(401);
    const anon = await anonymousUser();
    expect((await arrive(anon, body)).body.error).toBe("unauthorized");
    expect(await rows(anon.id)).toEqual([]);
  });

  it("validates the body and the host", async () => {
    const user = await newUser();
    const url = "https://example.com/v";
    for (const body of [{}, { url }, { url, sid: "short" }, { url: "http://example.com", sid: newSid() }]) {
      expect((await arrive(user, body)).status).toBe(400);
    }
    for (const host of ["http://localhost:5173/g", "https://10.0.0.1/g", "https://nas.local/g", "https://intranet/g"]) {
      expect((await arrive(user, { url: host, sid: newSid() }, "https://api.jamful.social")).status, host).toBe(400);
    }
  });

  it("limits requests per IP", async () => {
    const ip = freshIp();
    let status = 200;
    for (let i = 0; i < 260 && status !== 429; i += 1) {
      status = (await api("POST", "/v2/presence/stop", { ip, body: {} })).status;
    }
    expect(status).toBe(429);
  });

  it("ends when the account is deleted", async () => {
    const player = await newUser();
    await curate(player, "https://example.com/d");
    expect((await arrive(player, { url: "https://example.com/d", sid: newSid() })).status).toBe(200);
    expect((await api("DELETE", "/v2/me", { token: player.token })).status).toBe(200);
    expect(await rows(player.id)).toEqual([]);
  });
});
