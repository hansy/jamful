import type { DiscoverResponse, FollowsResponse, ProfileResponse, SavedGamesResponse } from "@jamful/shared";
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
    expect(await saved(a)).toEqual([{ url: "https://game.example/play", title: "Renamed", saved_at: 5, curated: false }]);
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

describe("curated games", () => {
  const curate = (user: TestUser, url: string, curated = true) =>
    api("PUT", "/v2/saved/curated", { token: user.token, body: { url, curated } });
  const profile = (user: TestUser) => api<ProfileResponse>("GET", `/v2/people/${user.me.username}`);

  it("shows everyone the curated ones and nobody the rest", async () => {
    const user = await signedUp();
    await save(user, [{ url: "https://one.example/a", title: "One" }, { url: "https://two.example", title: "Two" }]);
    expect((await profile(user)).body.games).toEqual([]);
    expect((await curate(user, "https://one.example/a?ref=1")).status).toBe(200);
    expect((await saved(user)).filter((game) => game.curated).map((game) => game.title)).toEqual(["One"]);
    const page = await profile(user);
    expect(page.body.games.map((game) => game.url)).toEqual(["https://one.example/a"]);
    expect(JSON.stringify(page.body)).not.toContain("two.example");

    await curate(user, "https://one.example/a", false);
    expect((await profile(user)).body.games).toEqual([]);
    expect(await saved(user)).toHaveLength(2);
    await curate(user, "https://two.example");
    await api("POST", "/v2/saved/remove", { token: user.token, body: { urls: ["https://two.example"] } });
    expect((await profile(user)).body.games).toEqual([]);
  });

  it("needs a saved game, and a signed-up person to look at", async () => {
    expect((await curate(await signedUp(), "https://never.example")).body.error).toBe("not_found");
    expect((await profile(await newUser())).body.error).toBe("user_not_found");
  });

  it("gathers friends and people you follow in Discover, most people first", async () => {
    const [me, friend, followed, stranger] = [await signedUp(), await signedUp(), await signedUp(), await signedUp()];
    await befriend(me, friend);
    await follow(me, friend.me.username);
    await follow(me, followed.me.username);
    for (const [user, ...urls] of [
      [friend, "https://both.example"],
      [followed, "https://both.example", "https://single.example"],
      [stranger, "https://hidden.example"],
    ] as const) {
      await save(user, urls.map((url) => ({ url, title: url })));
      for (const url of urls) await curate(user, url);
    }
    const { games } = (await api<DiscoverResponse>("GET", "/v2/discover", { token: me.token })).body;
    expect(games.map((game) => [game.url, game.people.length])).toEqual([
      ["https://both.example", 2],
      ["https://single.example", 1],
    ]);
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
