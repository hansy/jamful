import type { SessionResponse } from "@jamful/shared";
import { describe, expect, it } from "vitest";
import { ANONYMOUS_TOKEN_TTL_SEC } from "../src/auth-jwt";
import { removeUnusedAccounts } from "../src/cleanup";
import { SELF } from "cloudflare:test";
import { anonymousUser, api, BASE, befriend, env, freshEmail, freshIp, friendCode, newUser, outboxCode, uniqueName, type TestUser } from "./helpers";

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
    // Its two-year token is no way into what is a Jamful account now.
    expect((await api("GET", "/me", { token: user.token })).status).toBe(401);
  });

  it("go into the account someone already has, which keeps what it had", async () => {
    const email = freshEmail();
    const account = await newUser(email);
    const [both, theirs, followed, follower] = [await newUser(), await newUser(), await newUser(), await newUser()];
    const user = await anonymousUser();
    await befriend(both, account);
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
    await api("PUT", "/me/hidden", { token: user.token, body: { hidden: true } });
    const code = await friendCode(user);

    const session = await signInByEmail(user, email);
    const token = session.access_token;
    expect(session).toMatchObject({ created: false, user: { id: account.id, username: account.me.username, hidden: true } });
    expect(await names(token, "friends")).toEqual([both.id, theirs.id].sort());
    expect(await names(theirs.token, "friends")).toEqual([account.id]);
    expect(await names(token, "following")).toEqual([followed.id]);
    expect((await curated(token)).length).toBe(2);
    expect((await api("GET", "/friend-code", { token })).body.code).toBe(code);
    const profile = await api("GET", `/people/${account.me.username}`);
    expect(profile.body.followers).toBe(1);
    expect(profile.body.games.length).toBe(2);
    expect((await api("POST", "/squad/sync", { token, body: { present: true } })).body.squad.invited).toMatchObject([{ id: theirs.id }]);
    expect((await api("GET", "/me", { token: user.token })).status).toBe(401);
    expect((await api("GET", `/people/${user.me.username}`)).status).toBe(404);
  });

  it("are not made by other sites, nor by one home over and over", async () => {
    const plain = await SELF.fetch(`${BASE}/auth/anonymous`, { method: "POST", headers: { Origin: "https://evil.example" } });
    expect(plain.status).toBe(400);
    const make = (ip: string) => api("POST", "/auth/anonymous", { ip, body: {} });
    for (let i = 1; i <= 60; i += 1) expect((await make(`2001:db8:0:7::${i.toString(16)}`)).status).toBe(200);
    expect((await make("2001:0DB8:0:7:aaaa:bbbb:cccc:dddd")).status).toBe(429);
    expect((await make("2001:db8:0:8::1")).status).toBe(200);
    expect((await make(freshIp())).status).toBe(200);
  });

  it("are removed when empty and unused, and never anything else", async () => {
    const day = 24 * 60 * 60 * 1000;
    const [empty, recent, starred, befriended, followed, unreachable] = await Promise.all(Array.from({ length: 6 }, () => anonymousUser()));
    const account = await newUser();
    await curate(starred!, GAME);
    await curate(unreachable!, GAME);
    await befriend(befriended!, account);
    await api("POST", "/following", { token: account.token, body: { username: followed!.me.username } });
    const unusedFor = (user: TestUser, ms: number) =>
      env.JAMFUL_D1.prepare(`UPDATE users SET last_login_at = ? WHERE id = ?`).bind(Date.now() - ms, user.id).run();
    await unusedFor(recent!, 29 * day);
    for (const user of [empty!, starred!, befriended!, followed!]) await unusedFor(user, 31 * day);
    const twoYears = ANONYMOUS_TOKEN_TTL_SEC * 1000 + 2 * day;
    for (const user of [unreachable!, account]) await unusedFor(user, twoYears);

    await removeUnusedAccounts(env.JAMFUL_D1);
    const left = async (user: TestUser) => (await api("GET", "/me", { token: user.token })).status;
    for (const user of [empty!, unreachable!]) expect(await left(user)).toBe(401);
    for (const user of [recent!, starred!, befriended!, followed!, account]) expect(await left(user)).toBe(200);
  });
});
