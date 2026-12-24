import { GENERATED_USERNAME_PATTERN, USERNAME_RENAME_COOLDOWN_MS, type Me } from "@jamful/shared";
import { describe, expect, it } from "vitest";
import { api, claimUsername, env, newUser, uniqueName, verifyEmail } from "./helpers";

describe("username rules", () => {
  it("anonymous accounts get a generated, unverified identity", async () => {
    const user = await newUser();
    expect(user.me.username).toMatch(GENERATED_USERNAME_PATTERN);
    expect(user.me.username_is_generated).toBe(true);
    expect(user.me.can_customize_username).toBe(false);
    expect(user.me.verified).toEqual({ email: false, google: false, x_username: null });
    expect(user.me.settings.friend_requests).toBe("anyone");
  });

  it("check reports reserved names and close variants", async () => {
    const user = await newUser();
    const check = async (n: string) =>
      (await api("GET", `/v2/usernames/check?name=${encodeURIComponent(n)}`, { token: user.token })).body;
    for (const name of ["admin", "admin_", "_admin", "4dmin", "adm1n", "admin1", "jamful", "jamful_hq",
      "the_jamful", "j4mful", "support", "moderator", "staff", "root", "null", "undefined", "me1", "everyone",
      "here", "official", "0fficial", "mods", "sup_port", "ADMIN"]) {
      expect(await check(name), name).toEqual({ available: false, reason: "reserved" });
    }
    for (const name of ["badminton", "meadow", "rooted_tree", "helpful_hans"]) {
      expect(await check(name), name).toEqual({ available: true });
    }
    // A verified user can't claim a variant either.
    await verifyEmail(user);
    const claim = await claimUsername(user, "4dm1n");
    expect(claim.status).toBe(409);
    expect(claim.body.error).toBe("username_reserved");
  });

  it("check reports invalid, reserved, taken and available", async () => {
    const owner = await newUser();
    await verifyEmail(owner);
    const name = uniqueName("taken");
    expect((await claimUsername(owner, name)).status).toBe(200);

    const user = await newUser();
    const check = async (n: string) =>
      (await api("GET", `/v2/usernames/check?name=${encodeURIComponent(n)}`, { token: user.token })).body;
    expect(await check("ab")).toEqual({ available: false, reason: "invalid" });
    expect(await check("has-hyphen")).toEqual({ available: false, reason: "invalid" });
    expect(await check("swift-otter-123")).toEqual({ available: false, reason: "invalid" });
    expect(await check("Admin")).toEqual({ available: false, reason: "reserved" });
    expect(await check(name.toUpperCase())).toEqual({ available: false, reason: "taken" });
    expect(await check(uniqueName("free"))).toEqual({ available: true });

    expect((await api("GET", "/v2/usernames/check?name=abc")).status).toBe(401);
  });

  it("claiming requires a verified email or X", async () => {
    const user = await newUser();
    const res = await claimUsername(user, uniqueName("x"));
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("verification_required");
  });

  it("claims, lowercases, and enforces the rename cooldown", async () => {
    const user = await newUser();
    const verified = await verifyEmail(user);
    expect(verified.can_customize_username).toBe(true);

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

    expect((await claimUsername(user, "x")).body.error).toBe("username_invalid");
    expect((await claimUsername(user, "support")).body.error).toBe("username_reserved");
  });

  it("rejects taken names case-insensitively", async () => {
    const a = await newUser();
    const b = await newUser();
    await verifyEmail(a);
    await verifyEmail(b);
    const name = uniqueName("dup");
    expect((await claimUsername(a, name)).status).toBe(200);
    const res = await claimUsername(b, name.toUpperCase());
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("username_taken");
  });

  it("settles a claim race through the unique index", async () => {
    const users = await Promise.all([newUser(), newUser(), newUser(), newUser()]);
    await Promise.all(users.map((u) => verifyEmail(u)));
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
    await verifyEmail(owner);
    await verifyEmail(other);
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

  it("generated names are never held", async () => {
    const user = await newUser();
    await verifyEmail(user);
    const generated = user.me.username;
    expect((await claimUsername(user, uniqueName("g"))).status).toBe(200);
    const hold = await env.JAMFUL_D1.prepare("SELECT 1 FROM username_holds WHERE username_norm = ?")
      .bind(generated)
      .first();
    expect(hold).toBeNull();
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

  it("PATCH /v2/me/settings updates the request policy", async () => {
    const user = await newUser();
    const res = await api<Me>("PATCH", "/v2/me/settings", { token: user.token, body: { friend_requests: "invite_only" } });
    expect(res.status).toBe(200);
    expect(res.body.settings.friend_requests).toBe("invite_only");
    const bad = await api("PATCH", "/v2/me/settings", { token: user.token, body: { friend_requests: "nobody" } });
    expect(bad.body.error).toBe("invalid_request");
  });

  it("DELETE /v2/me removes the account and its token stops working", async () => {
    const a = await newUser();
    const b = await newUser();
    const sent = await api("POST", "/v2/friends/requests", { token: a.token, body: { username: b.me.username } });
    expect(sent.status).toBe(200);
    // Feedback needs a verified account.
    await verifyEmail(a);
    const feedback = await api("POST", "/v2/feedback", { token: a.token, body: { url: "https://example.com/g", text: "keep me" } });
    expect(feedback.status).toBe(200);
    expect((await api("DELETE", "/v2/me", { token: a.token })).body).toEqual({ ok: true });
    expect((await api("GET", "/v2/me", { token: a.token })).status).toBe(401);
    const friends = await api("GET", "/v2/friends", { token: b.token });
    expect(friends.body.incoming).toEqual([]);
    // Feedback survives account deletion without the identity.
    const kept = await env.JAMFUL_D1.prepare("SELECT user_id, game_url, text FROM feedback WHERE text = 'keep me'").all();
    expect(kept.results).toEqual([{ user_id: null, game_url: "https://example.com/g", text: "keep me" }]);
  });

  it("rate limits anonymous account creation per IP", async () => {
    const ip = "203.0.113.77";
    let limited = null;
    for (let i = 0; i < 40; i += 1) {
      const res = await api("POST", "/v2/auth/anonymous", { ip });
      if (res.status === 429) {
        limited = res;
        break;
      }
    }
    expect(limited?.body.error).toBe("rate_limited");
    expect(limited?.headers.get("Retry-After")).toBeTruthy();
  });
});
