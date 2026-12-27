import { FRIEND_CODE_ALPHABET, MAX_FRIEND_CODES_PER_HOUR } from "@jamful/shared";
import { describe, expect, it } from "vitest";
import { addByCode, api, befriend, env, friendCode, newUser, type TestUser } from "./helpers";

async function friendsOf(user: TestUser): Promise<string[]> {
  const res = await api("GET", "/v2/friends", { token: user.token });
  expect(res.status).toBe(200);
  expect(Object.keys(res.body)).toEqual(["friends"]);
  return res.body.friends.map((f: { id: string }) => f.id);
}

const preview = (user: TestUser) => ({ id: user.id, username: user.me.username, avatar: null, x_username: null });

describe("friend codes", () => {
  it("each person has one, and it stays the same", async () => {
    const [a, b] = [await newUser(), await newUser()];
    const code = await friendCode(a);
    expect(code).toMatch(new RegExp(`^[${FRIEND_CODE_ALPHABET}]{6}$`));
    const again = await Promise.all([friendCode(b), friendCode(b), friendCode(b), friendCode(a)]);
    expect(new Set(again.slice(0, 3)).size).toBe(1);
    expect(again[0]).not.toBe(code);
    expect(again[3]).toBe(code);
  });

  it("make both friends at once, for as many people as use one", async () => {
    const [a, b, c] = [await newUser(), await newUser(), await newUser()];
    const code = await friendCode(a);
    const added = await addByCode(b, code);
    expect(added.status).toBe(200);
    expect(added.body).toEqual({ friend: preview(a), added: true });
    expect((await addByCode(c, code)).body.added).toBe(true);
    expect((await friendsOf(a)).sort()).toEqual([b.id, c.id].sort());
    expect(await friendsOf(b)).toEqual([a.id]);

    // Already friends, whoever's code it is.
    expect((await addByCode(b, code)).body).toEqual({ friend: preview(a), added: false });
    expect((await addByCode(a, await friendCode(b))).body).toEqual({ friend: preview(b), added: false });
    expect(await friendsOf(b)).toEqual([a.id]);
  });

  it("work however they are typed, and as a whole link", async () => {
    const a = await newUser();
    const code = await friendCode(a);
    for (const typed of [
      ` ${code.toLowerCase()} `,
      `${code.slice(0, 3)} ${code.slice(3)}`,
      `${code.slice(0, 3)}-${code.slice(3)}`,
      `https://jamful.test/add/${code}`,
      `jamful.test/add/${code}/?from=chat`,
    ]) {
      expect((await addByCode(await newUser(), typed)).status, typed).toBe(200);
    }
  });

  it("show whose they are to anyone", async () => {
    const a = await newUser();
    const code = await friendCode(a);
    const seen = await api("GET", `/v2/friend-code/${code}`, { headers: { Origin: "https://jamful.test" } });
    expect(seen.status).toBe(200);
    expect(seen.body).toEqual({ owner: preview(a) });
    expect(seen.headers.get("Access-Control-Allow-Origin")).toBe("https://jamful.test"); // SITE_URL in tests
  });

  it("refuse your own, unknown and malformed ones", async () => {
    const a = await newUser();
    const own = await addByCode(a, await friendCode(a));
    expect(own.status).toBe(400);
    expect(own.body.error).toBe("cannot_add_self");
    const gone = await newUser();
    const code = await friendCode(gone);
    await api("DELETE", "/v2/me", { token: gone.token });
    for (const bad of [code, "K7M2Q", "K7M2QXX", "K7M2Q0", "'; --"]) {
      const res = await addByCode(a, bad);
      expect(res.status, bad).toBe(404);
      expect(res.body.error).toBe("friend_code_not_found");
      expect((await api("GET", `/v2/friend-code/${encodeURIComponent(bad)}`)).body.error).toBe("friend_code_not_found");
    }
    for (const body of [{}, { code: 7 }, { code: "" }, { code: "K".repeat(300) }]) {
      expect((await api("POST", "/v2/friends", { token: a.token, body })).body.error).toBe("invalid_request");
    }
    expect(await friendsOf(a)).toEqual([]);
  });

  it("can't be guessed: tries are limited per person", async () => {
    const a = await newUser();
    for (let i = 0; i < MAX_FRIEND_CODES_PER_HOUR; i += 1) {
      expect((await addByCode(a, "ZZZZZZ")).body.error).toBe("friend_code_not_found");
    }
    const limited = await addByCode(a, "ZZZZZZ");
    expect(limited.status).toBe(429);
    expect(limited.body.error).toBe("rate_limited");
  });

  it("need an account", async () => {
    expect((await api("GET", "/v2/friends")).status).toBe(401);
    expect((await api("GET", "/v2/friend-code")).status).toBe(401);
    expect((await api("POST", "/v2/friends", { body: { code: "K7M2QX" } })).body.error).toBe("unauthorized");
  });
});

describe("friends", () => {
  it("removing one removes both sides, and their code still works", async () => {
    const [a, b] = [await newUser(), await newUser()];
    await befriend(a, b);
    expect((await api("DELETE", `/v2/friends/${a.id}`, { token: b.token })).body).toEqual({ ok: true });
    expect(await friendsOf(a)).toEqual([]);
    expect(await friendsOf(b)).toEqual([]);
    expect((await addByCode(b, await friendCode(a))).body.added).toBe(true);
  });

  it("blocks end a friendship and stop the codes of both", async () => {
    const [a, b] = [await newUser(), await newUser()];
    await befriend(a, b);
    expect((await api("POST", "/v2/blocks", { token: a.token, body: { user_id: b.id } })).body).toEqual({ ok: true });
    expect(await friendsOf(a)).toEqual([]);
    expect(await friendsOf(b)).toEqual([]);
    expect((await api("GET", "/v2/blocks", { token: a.token })).body.blocked.map((u: { id: string }) => u.id)).toEqual([b.id]);
    expect((await addByCode(b, await friendCode(a))).body.error).toBe("friend_code_not_found");
    expect((await addByCode(a, await friendCode(b))).body.error).toBe("friend_code_not_found");

    expect((await api("DELETE", `/v2/blocks/${b.id}`, { token: a.token })).body).toEqual({ ok: true });
    expect((await addByCode(b, await friendCode(a))).body.added).toBe(true);

    expect((await api("POST", "/v2/blocks", { token: a.token, body: { user_id: a.id } })).body.error).toBe("cannot_add_self");
    expect((await api("POST", "/v2/blocks", { token: a.token, body: { user_id: "usr_missing" } })).body.error).toBe("user_not_found");
  });

  it("two codes used at the same moment keep one friendship", async () => {
    const [a, b] = [await newUser(), await newUser()];
    const [codeA, codeB] = [await friendCode(a), await friendCode(b)];
    const both = await Promise.all([addByCode(a, codeB), addByCode(b, codeA)]);
    expect(both.map((r) => r.status)).toEqual([200, 200]);
    const rows = await env.JAMFUL_D1.prepare("SELECT COUNT(*) AS n FROM friendships WHERE user_id = ? OR friend_user_id = ?")
      .bind(a.id, a.id)
      .first<{ n: number }>();
    expect(rows?.n).toBe(2);
  });
});
