import { expect, it } from "vitest";
import { addByCode, api, env, freshEmail, friendCode, newUser } from "./helpers";

it("no answer holds an email address, a visit id or anything private about someone else", async () => {
  const email = freshEmail();
  const [player, friend] = [await newUser(email), await newUser()];
  await env.JAMFUL_D1.prepare("UPDATE users SET x_user_id = ?, x_username = 'RealXHandle' WHERE id = ?").bind(`x-${player.id}`, player.id).run();
  const code = await friendCode(player);
  expect((await addByCode(friend, code)).status).toBe(200);
  await api("POST", "/following", { token: friend.token, body: { username: player.me.username } });
  const sid = crypto.randomUUID();
  const url = "https://game.example.com/x";
  const games = [{ url: "https://private.example.com", title: "Private", saved_at: 1 }, { url, title: "G", saved_at: 1 }];
  expect((await api("POST", "/saved", { token: player.token, body: { games } })).status).toBe(200);
  await api("PUT", "/saved/curated", { token: player.token, body: { url, curated: true } });
  expect((await api("POST", "/presence", { token: player.token, body: { url: `${url}?y=secret`, title: "G", sid } })).status).toBe(200);

  const get = async (path: string, token?: string) => (await api("GET", path, { token })).body;
  const others = {
    friends: await get("/friends", friend.token),
    following: await get("/following", friend.token),
    feed: await get("/feed", friend.token),
    profile: await get(`/people/${player.me.username}`),
    discover: await get("/discover", friend.token),
  };
  const person = ["avatar", "id", "username"];
  for (const who of [others.friends.friends[0], others.following.following[0], others.feed.entries[0].friend]) {
    expect(Object.keys(who).sort()).toEqual(person);
  }
  const all = JSON.stringify([others, await get("/me", player.token)]);
  expect(JSON.stringify(others)).not.toContain("RealXHandle");
  for (const secret of [email.split("@")[0]!, sid, "y=secret", "private.example.com"]) expect(all).not.toContain(secret);
  expect(all).not.toMatch(/x_user_id|google_user_id|username_norm|code_hash|refresh/);
});
