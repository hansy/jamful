import type { FollowsResponse, SavedGamesResponse } from "@jamful/shared";
import { describe, expect, it } from "vitest";
import { api, befriend, newUser, verifyEmail, type TestUser } from "./helpers";

async function signedUp(): Promise<TestUser> {
  const user = await newUser();
  await verifyEmail(user);
  return user;
}

const save = (user: TestUser, games: unknown) => api("POST", "/v2/saved", { token: user.token, body: { games } });
const saved = async (user: TestUser) =>
  (await api<SavedGamesResponse>("GET", "/v2/saved", { token: user.token })).body.games;
const follow = (user: TestUser, username: string) =>
  api("POST", "/v2/following", { token: user.token, body: { username } });
const follows = async (user: TestUser) =>
  (await api<FollowsResponse>("GET", "/v2/following", { token: user.token })).body;

describe("saved games", () => {
  it("keeps origin and path only, once per game, for the owner alone", async () => {
    const [a, b] = [await signedUp(), await signedUp()];
    expect((await save(a, [{ url: "https://Game.example/play/?token=1#x", title: "Game", saved_at: 5 }])).status).toBe(200);
    expect((await save(a, [{ url: "https://game.example/play", title: "Renamed", saved_at: 9 }])).status).toBe(200);
    expect(await saved(a)).toEqual([{ url: "https://game.example/play", title: "Renamed", saved_at: 5 }]);
    expect(await saved(b)).toEqual([]);
    await api("POST", "/v2/saved/remove", { token: a.token, body: { urls: ["https://game.example/play"] } });
    expect(await saved(a)).toEqual([]);
  });

  it("refuses strangers, anonymous accounts and bad games", async () => {
    expect((await api("GET", "/v2/saved")).status).toBe(401);
    expect((await save(await newUser(), [{ url: "https://a.example" }])).body.error).toBe("verification_required");
    const user = await signedUp();
    expect((await save(user, [{ url: "javascript:alert(1)" }])).body.error).toBe("invalid_request");
    expect((await save(user, [])).body.error).toBe("invalid_request");
  });
});

describe("following", () => {
  it("is one way, needs no approval, and either side can end it", async () => {
    const [a, b] = [await signedUp(), await signedUp()];
    expect((await follow(a, b.me.username)).body.id).toBe(b.id);
    expect((await follow(a, b.me.username)).status).toBe(200);
    expect((await follows(a)).following.map((u) => u.id)).toEqual([b.id]);
    expect((await follows(b)).followers.map((u) => u.id)).toEqual([a.id]);
    expect((await follows(b)).following).toEqual([]);
    expect((await api("GET", "/v2/friends", { token: a.token })).body.friends).toEqual([]);

    await api("DELETE", `/v2/followers/${a.id}`, { token: b.token });
    expect((await follows(a)).following).toEqual([]);
    await follow(a, b.me.username);
    await api("DELETE", `/v2/following/${b.id}`, { token: a.token });
    expect((await follows(b)).followers).toEqual([]);
  });

  it("ends with a block and can't start again", async () => {
    const [a, b] = [await signedUp(), await signedUp()];
    await befriend(a, b);
    await follow(a, b.me.username);
    await follow(b, a.me.username);
    await api("POST", "/v2/blocks", { token: b.token, body: { user_id: a.id } });
    expect(await follows(a)).toEqual({ following: [], followers: [] });
    expect((await follow(a, b.me.username)).body.error).toBe("user_not_found");
    expect((await follow(a, a.me.username)).body.error).toBe("cannot_follow_self");
  });
});
