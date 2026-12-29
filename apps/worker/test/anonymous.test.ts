import type { SessionResponse } from "@jamful/shared";
import { describe, expect, it } from "vitest";
import { anonymousUser, api, befriend, env, freshEmail, newUser, outboxCode, uniqueName, type TestUser } from "./helpers";

const GAME = "https://game.example/play";

async function signInByEmail(user: TestUser, email: string): Promise<SessionResponse> {
  await api("POST", "/auth/email/start", { body: { email } });
  const code = await outboxCode(email);
  const res = await api<SessionResponse>("POST", "/auth/email/verify", { token: user.token, body: { email, code } });
  expect(res.status).toBe(200);
  return res.body;
}

async function curate(user: TestUser, url: string, at?: number): Promise<void> {
  expect((await api("POST", "/saved", { token: user.token, body: { games: [{ url, title: "Game", saved_at: at }] } })).status).toBe(200);
  expect((await api("PUT", "/saved/curated", { token: user.token, body: { url, curated: true } })).status).toBe(200);
}

const names = async (token: string, list: "friends" | "following") => {
  const { body } = await api("GET", `/${list}`, { token });
  return (body[list] as { id: string }[]).map((p) => p.id).sort();
};
const curated = async (token: string) =>
  (await api("GET", "/saved", { token })).body.games
    .filter((g: { curated_at: number | null }) => g.curated_at)
    .map((g: { url: string }) => g.url)
    .sort();

describe("anonymous accounts", () => {
  it("can do everything but pick a username, and have no AT Protocol account coming", async () => {
    const user = await anonymousUser();
    const friend = await anonymousUser();
    expect(user.me).toMatchObject({ anonymous: true, username_is_generated: true });
    await befriend(user, friend);
    await curate(user, GAME);
    expect((await api("POST", "/following", { token: user.token, body: { username: friend.me.username } })).status).toBe(200);
    expect((await api("POST", "/squad/invite", { token: user.token, body: { user_id: friend.id } })).body.squad).not.toBeNull();
    const rename = await api("PUT", "/me/username", { token: user.token, body: { username: uniqueName() } });
    expect(rename.body.error).toBe("invalid_request");
    const rows = await env.JAMFUL_D1.prepare(`SELECT 1 FROM atproto_accounts WHERE user_id IN (?, ?)`).bind(user.id, friend.id).all();
    expect(rows.results).toEqual([]);
  });

  it("become the Jamful account, with all they have", async () => {
    const user = await anonymousUser();
    const friend = await newUser();
    await befriend(user, friend);
    await curate(user, GAME);
    const session = await signInByEmail(user, freshEmail());
    expect(session).toMatchObject({ created: true, user: { id: user.id, username: user.me.username, anonymous: false } });
    expect(await names(session.access_token, "friends")).toEqual([friend.id]);
    expect(await curated(session.access_token)).toEqual([GAME]);
  });

  it("go into the account someone already has, which keeps what it had", async () => {
    const email = freshEmail();
    const account = await newUser(email);
    const [both, theirs, followed, follower] = [await newUser(), await newUser(), await newUser(), await newUser()];
    const user = await anonymousUser();
    await befriend(account, both);
    await befriend(user, both);
    await befriend(user, theirs);
    // Their own other account.
    await befriend(user, account);
    await api("POST", "/following", { token: user.token, body: { username: followed.me.username } });
    await api("POST", "/following", { token: follower.token, body: { username: user.me.username } });
    await curate(account, GAME);
    await curate(user, GAME);
    await curate(user, "https://other.example/");
    await api("POST", "/squad/invite", { token: user.token, body: { user_id: theirs.id } });

    const session = await signInByEmail(user, email);
    const token = session.access_token;
    expect(session).toMatchObject({ created: false, user: { id: account.id, username: account.me.username } });
    expect(await names(token, "friends")).toEqual([both.id, theirs.id].sort());
    expect(await names(theirs.token, "friends")).toEqual([account.id]);
    expect(await names(token, "following")).toEqual([followed.id]);
    expect((await curated(token)).length).toBe(2);
    const profile = await api("GET", `/people/${account.me.username}`);
    expect(profile.body.followers).toBe(1);
    expect(profile.body.games.length).toBe(2);
    expect((await api("POST", "/squad/sync", { token, body: { present: true } })).body.squad.invited).toMatchObject([{ id: theirs.id }]);
    expect((await api("GET", "/me", { token: user.token })).status).toBe(401);
    expect((await api("GET", `/people/${user.me.username}`)).status).toBe(404);
  });
});
