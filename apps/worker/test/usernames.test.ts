import { USERNAME_RENAME_COOLDOWN_MS, type Me } from "@jamful/shared";
import { describe, expect, it } from "vitest";
import { api, befriend, claimUsername, env, newUser, uniqueName } from "./helpers";

describe("username rules", () => {
  it("check reports reserved names and close variants", async () => {
    const user = await newUser();
    const check = async (n: string) =>
      (await api("GET", `/v2/usernames/check?name=${encodeURIComponent(n)}`, { token: user.token })).body;
    for (const name of ["admin", "adm-in", "admin-1", "4dmin", "adm1n", "admin1", "jamful", "jamful-hq",
      "the-jamful", "j4mful", "support", "moderator", "staff", "root", "null", "undefined", "me1", "everyone",
      "here", "official", "0fficial", "mods", "sup-port", "ADMIN", "xn--gus-abc"]) {
      expect(await check(name), name).toEqual({ available: false, reason: "reserved" });
    }
    for (const name of ["badminton", "meadow", "rooted-tree", "helpful-hans", "a--b", "123"]) {
      expect(await check(name), name).toEqual({ available: true });
    }
    // Nor can a variant be claimed.
    const claim = await claimUsername(user, "4dm1n");
    expect(claim.status).toBe(409);
    expect(claim.body.error).toBe("username_reserved");
  });

  it("only allows what fits in a handle", async () => {
    const user = await newUser();
    for (const name of ["ab", "under_score", "-abc", "abc-", "a.b.c", "é-clair", "a".repeat(19)]) {
      const res = await api("GET", `/v2/usernames/check?name=${encodeURIComponent(name)}`, { token: user.token });
      expect(res.body, name).toEqual({ available: false, reason: "invalid" });
    }
  });

  it("claims, lowercases, and enforces the rename cooldown", async () => {
    const user = await newUser();

    const name = uniqueName("Hans");
    const res = await claimUsername(user, `  ${name}  `);
    expect(res.status).toBe(200);
    expect(res.body.username).toBe(name.toLowerCase());
    expect(res.body.username_is_generated).toBe(false);
    expect(res.body.username_change_available_at).toBeGreaterThan(Date.now() + USERNAME_RENAME_COOLDOWN_MS - 60_000);

    const again = await claimUsername(user, uniqueName("other"));
    expect(again.status).toBe(409);
    expect(again.body.error).toBe("username_change_too_soon");

    // Same name again is a no-op, not a rename.
    expect((await claimUsername(user, name)).status).toBe(200);

    expect((await claimUsername(user, "abc-")).body.error).toBe("username_invalid");
    expect((await claimUsername(user, "support")).body.error).toBe("username_reserved");
  });

  it("rejects taken names case-insensitively", async () => {
    const a = await newUser();
    const b = await newUser();
    const name = uniqueName("dup");
    expect((await claimUsername(a, name)).status).toBe(200);
    const res = await claimUsername(b, name.toUpperCase());
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("username_taken");
  });

  it("settles a claim race through the unique index", async () => {
    const users = await Promise.all([newUser(), newUser(), newUser(), newUser()]);
    const name = uniqueName("race");
    const results = await Promise.all(users.map((u) => claimUsername(u, name)));
    const ok = results.filter((r) => r.status === 200);
    const taken = results.filter((r) => r.body?.error === "username_taken");
    expect(ok).toHaveLength(1);
    expect(taken).toHaveLength(users.length - 1);
    const owners = await env.JAMFUL_D1.prepare("SELECT COUNT(*) AS n FROM users WHERE username_norm = ?")
      .bind(name)
      .first<{ n: number }>();
    expect(owners?.n).toBe(1);
  });

  it("holds an old custom name for its owner only", async () => {
    const owner = await newUser();
    const other = await newUser();
    const first = uniqueName("first");
    const second = uniqueName("second");
    expect((await claimUsername(owner, first)).status).toBe(200);

    // Pretend the cooldown has passed, then rename.
    const past = Date.now() - USERNAME_RENAME_COOLDOWN_MS - 1000;
    await env.JAMFUL_D1.prepare("UPDATE users SET username_changed_at = ? WHERE id = ?").bind(past, owner.id).run();
    expect((await claimUsername(owner, second)).status).toBe(200);

    const check = await api("GET", `/v2/usernames/check?name=${first}`, { token: other.token });
    expect(check.body).toEqual({ available: false, reason: "held" });
    const steal = await claimUsername(other, first);
    expect(steal.body.error).toBe("username_taken");

    const ownCheck = await api("GET", `/v2/usernames/check?name=${first}`, { token: owner.token });
    expect(ownCheck.body).toEqual({ available: true });
    await env.JAMFUL_D1.prepare("UPDATE users SET username_changed_at = ? WHERE id = ?").bind(past, owner.id).run();
    const takeBack = await claimUsername(owner, first);
    expect(takeBack.status).toBe(200);
    expect(takeBack.body.username).toBe(first);

    // The second name is now held for the owner; expired holds release it.
    await env.JAMFUL_D1.prepare("UPDATE username_holds SET expires_at = ? WHERE username_norm = ?")
      .bind(Date.now() - 1, second)
      .run();
    expect((await claimUsername(other, second)).status).toBe(200);
  });

  it("GET /v2/me returns Me and a refreshed token header", async () => {
    const user = await newUser();
    const res = await api<Me>("GET", "/v2/me", { token: user.token });
    expect(res.status).toBe(200);
    expect(res.body.id).toBe(user.id);
    const refreshed = res.headers.get("X-Jamful-Access-Token");
    expect(refreshed).toBeTruthy();
    expect((await api("GET", "/v2/me", { token: refreshed! })).status).toBe(200);
    expect((await api("GET", "/v2/me", { token: "garbage" })).status).toBe(401);
  });

  it("DELETE /v2/me removes the account and its token stops working", async () => {
    const a = await newUser();
    const b = await newUser();
    await befriend(a, b);
    expect((await api("DELETE", "/v2/me", { token: a.token })).body).toEqual({ ok: true });
    expect((await api("GET", "/v2/me", { token: a.token })).status).toBe(401);
    const friends = await api("GET", "/v2/friends", { token: b.token });
    expect(friends.body.friends).toEqual([]);
  });
});
