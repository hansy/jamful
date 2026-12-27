import type { DiscoverResponse, FollowsResponse, ProfileResponse, SavedGamesResponse } from "@jamful/shared";
import { env } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { anonymousUser, api, befriend, newUser, type TestUser } from "./helpers";

async function signedUp(): Promise<TestUser> {
  const user = await newUser();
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
    expect(await saved(a)).toEqual([{ url: "https://game.example/play", genres: [], cover: null, title: "Renamed", saved_at: 5, curated_at: null }]);
    expect(await saved(b)).toEqual([]);
    await api("POST", "/v2/saved/remove", { token: a.token, body: { urls: ["https://game.example/play"] } });
    expect(await saved(a)).toEqual([]);
  });

  it("refuses strangers, anonymous accounts and bad games", async () => {
    expect((await api("GET", "/v2/saved")).status).toBe(401);
    expect((await save(await anonymousUser(), [{ url: "https://a.example" }])).body.error).toBe("unauthorized");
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
    expect((await saved(user)).filter((game) => game.curated_at).map((game) => game.title)).toEqual(["One"]);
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

  it("puts one back where it was, but never later than now", async () => {
    const user = await signedUp();
    const urls = ["https://one.example", "https://two.example"];
    await save(user, urls.map((url) => ({ url, title: url })));
    for (const url of urls) await curate(user, url);
    const order = async () => (await profile(user)).body.games.map((game) => game.url);
    const at = (url: string, curated_at: number) =>
      api("PUT", "/v2/saved/curated", { token: user.token, body: { url, curated: true, curated_at } });
    await curate(user, urls[1]!, false);
    await at(urls[1]!, Date.now() - 60_000);
    expect(await order()).toEqual(urls);
    await curate(user, urls[1]!, false);
    await at(urls[1]!, Date.now() + 60_000);
    await curate(user, urls[0]!, false);
    await new Promise((resolve) => setTimeout(resolve, 5));
    await curate(user, urls[0]!);
    expect(await order()).toEqual(urls);
  });

  it("needs a saved game", async () => {
    expect((await curate(await signedUp(), "https://never.example")).body.error).toBe("not_found");
  });

  it("puts games from friends and people you follow in Discover, once a day", async () => {
    const [me, friend, followed, stranger] = [await signedUp(), await signedUp(), await signedUp(), await signedUp()];
    await befriend(me, friend);
    await follow(me, friend.me.username);
    await follow(me, followed.me.username);
    const yesterday = Date.now() - 24 * 60 * 60 * 1000;
    const add = async (user: TestUser, name: string, at: number) => {
      const url = `https://${name}.example`;
      await save(user, [{ url, title: name }]);
      await curate(user, url);
      await env.JAMFUL_D1.prepare("UPDATE saved_games SET curated_at = ? WHERE user_id = ? AND url LIKE ?")
        .bind(at, user.id, `${url}%`)
        .run();
    };
    const discover = async () => (await api<DiscoverResponse>("GET", "/v2/discover", { token: me.token })).body.games;

    await add(friend, "both", yesterday - 9000);
    await add(followed, "both", yesterday);
    await add(followed, "single", yesterday - 1000);
    await add(friend, "mine", yesterday);
    await add(friend, "today", Date.now());
    await add(stranger, "hidden", yesterday);
    await save(followed, [{ url: "https://uncurated.example", title: "uncurated" }]);
    await save(me, [{ url: "https://mine.example", title: "mine" }]);
    expect((await discover()).map((game) => [game.title, game.people.length])).toEqual([["both", 2], ["single", 1]]);

    for (let i = 0; i < 20; i++) await add(followed, `more${i}`, yesterday - 5000 - i);
    const full = (await discover()).map((game) => game.title);
    expect(full).toHaveLength(20);
    expect(full.slice(0, 3)).toEqual(["both", "single", "more0"]);
    // Saving one takes it out and lets the next in.
    await save(me, [{ url: "https://single.example", title: "single" }]);
    expect((await discover()).map((game) => game.title)).toEqual([...full.filter((title) => title !== "single"), "more18"]);
  });

  it("balances Discover between friends and follows, and between the people in each", async () => {
    const [me, busyFriend, quietFriend, busyFollowed, quietFollowed] = await Promise.all(Array.from({ length: 5 }, signedUp));
    await befriend(me!, busyFriend!);
    await befriend(me!, quietFriend!);
    await follow(me!, busyFollowed!.me.username);
    await follow(me!, quietFollowed!.me.username);
    // Newest first is busy followed, busy friend, then the quiet ones, much older.
    const day = 24 * 60 * 60 * 1000;
    const add = async (user: TestUser, name: string, count: number, daysAgo: number) => {
      await save(user, Array.from({ length: count }, (_, i) => ({ url: `https://${name}${i}.example`, title: name })));
      await env.JAMFUL_D1.prepare("UPDATE saved_games SET curated_key = key, curated_at = ? - rowid WHERE user_id = ?")
        .bind(Date.now() - daysAgo * day, user.id)
        .run();
    };
    const discover = async () => {
      const { games } = (await api<DiscoverResponse>("GET", "/v2/discover", { token: me!.token })).body;
      const count: Record<string, number> = {};
      for (const game of games) count[game.title] = (count[game.title] ?? 0) + 1;
      return { count, order: [...new Set(games.map((game) => game.title))] };
    };
    await add(busyFollowed!, "busyFollowed", 40, 1);
    expect((await discover()).count).toEqual({ busyFollowed: 20 });
    await add(quietFriend!, "quietFriend", 2, 300);
    await add(quietFollowed!, "quietFollowed", 1, 400);
    expect((await discover()).count).toEqual({ busyFollowed: 17, quietFriend: 2, quietFollowed: 1 });
    await add(busyFriend!, "busyFriend", 40, 2);
    expect(await discover()).toEqual({
      count: { busyFollowed: 9, busyFriend: 8, quietFriend: 2, quietFollowed: 1 },
      order: ["busyFollowed", "busyFriend", "quietFriend", "quietFollowed"],
    });
  });

  it("keeps the follower count through everything that ends a follow", async () => {
    const [star, a, b, c] = [await signedUp(), await signedUp(), await signedUp(), await signedUp()];
    const followers = async () => (await profile(star)).body.followers;
    const followStar = (who: TestUser) => api("POST", "/v2/following", { token: who.token, body: { username: star.me.username } });
    await followStar(a);
    await followStar(a);
    expect(await followers()).toBe(1);
    await api("DELETE", `/v2/following/${star.id}`, { token: a.token });
    await api("DELETE", `/v2/following/${star.id}`, { token: a.token });
    expect(await followers()).toBe(0);
    for (const who of [a, b, c]) await followStar(who);
    expect(await followers()).toBe(3);
    // Blocking from either side.
    await api("POST", "/v2/blocks", { token: star.token, body: { user_id: a.id } });
    await api("POST", "/v2/blocks", { token: b.token, body: { user_id: star.id } });
    expect(await followers()).toBe(1);
    await api("DELETE", "/v2/me", { token: c.token });
    expect(await followers()).toBe(0);
  });
});

describe("following", () => {
  it("is one way, needs no approval, and either side can end it", async () => {
    const [a, b] = [await signedUp(), await signedUp()];
    expect((await follow(a, b.me.username)).body.id).toBe(b.id);
    expect((await follow(a, b.me.username)).status).toBe(200);
    expect((await follows(a)).following.map((u) => u.id)).toEqual([b.id]);
    expect((await api("GET", `/v2/people/${b.me.username}`)).body.followers).toBe(1);
    expect((await follows(b)).following).toEqual([]);
    expect((await api("GET", "/v2/friends", { token: a.token })).body.friends).toEqual([]);

    await api("DELETE", `/v2/followers/${a.id}`, { token: b.token });
    expect((await follows(a)).following).toEqual([]);
    await follow(a, b.me.username);
    await api("DELETE", `/v2/following/${b.id}`, { token: a.token });
    expect((await api("GET", `/v2/people/${b.me.username}`)).body.followers).toBe(0);
  });
});
