/**
 * Spec 2, 3.1, 3.3, 3.5, 3.6, 4.1, 4.5: production manifest, dead E2E code, dev-flag guards,
 * v1 inert routes, no private data in any response, presence URL validation, rate limits.
 * No browser needed except for the production-build checks (file inspection only).
 */
import { execSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { EXTENSION_DIR, PROD_EXTENSION_BUILD, REPO_ROOT, WORKER_DIRECT, WORKER_NOFLAGS } from "../harness/config";
import { expect, test } from "../harness/fixtures";
import { api, newApiUser, outboxCode, pollUntil, uniq, uniqEmail, verifyAndClaim } from "../harness/jamful";
import { GENERATED_USERNAME_PATTERN, MAX_FRIEND_REQUESTS_PER_HOUR } from "../harness/shared";

function filesUnder(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...filesUnder(p));
    else out.push(p);
  }
  return out;
}

const FORBIDDEN = ["tabs", "<all_urls>", "scripting", "history", "bookmarks"];
const PREVIEW_KEYS = ["avatar_url", "id", "username", "x_username"];

test.describe("production build and manifest", () => {
  test("Chrome production manifest matches spec 4.1 / section 2 and contains no E2E or dev paths", async () => {
    test.setTimeout(240_000);
    execSync("bun run build", {
      cwd: EXTENSION_DIR,
      env: { ...process.env, WXT_API_BASE_URL: "https://api.jamful.social", WXT_E2E: "" },
      stdio: "ignore",
    });
    const m = JSON.parse(readFileSync(join(PROD_EXTENSION_BUILD, "manifest.json"), "utf8"));
    expect(m.manifest_version).toBe(3);
    expect([...m.permissions].sort()).toEqual(["activeTab", "alarms", "identity", "storage"]);
    expect(m.host_permissions).toEqual(["https://api.jamful.social/*"]);
    expect(m.optional_host_permissions).toEqual(["https://*/*"]);
    expect(m.externally_connectable).toEqual({ matches: ["https://jamful.social/*"] });
    expect(m.commands?._execute_action?.suggested_key).toBeTruthy();
    const allPerms = [...(m.permissions ?? []), ...(m.host_permissions ?? []), ...(m.optional_permissions ?? []), ...(m.optional_host_permissions ?? [])];
    for (const f of FORBIDDEN) expect(allPerms).not.toContain(f);
    expect(m.content_scripts, "no content scripts").toBeUndefined();
    expect(m.web_accessible_resources, "no web-accessible resources").toBeUndefined();

    const js = filesUnder(PROD_EXTENSION_BUILD).filter((f) => /\.(js|html|json)$/.test(f));
    const hits: string[] = [];
    for (const f of js) {
      const text = readFileSync(f, "utf8");
      // (api-base.ts's validation helper legitimately mentions api.jamful.localhost / 127.0.0.1.)
      for (const needle of [/e2eTabId/, /https:\/\/jamful\.localhost/, /\/v2\/dev\/outbox/, /WXT_E2E/, /http:\/\/localhost\/\*/]) {
        if (needle.test(text)) hits.push(`${f.replace(PROD_EXTENSION_BUILD, "")}: ${needle}`);
      }
    }
    expect(hits, "dev/E2E strings in the production build").toEqual([]);
  });

  test("Firefox production build compiles with data_collection_permissions and no externally_connectable", async () => {
    test.setTimeout(240_000);
    execSync("bun run build:firefox", {
      cwd: EXTENSION_DIR,
      env: { ...process.env, WXT_API_BASE_URL: "https://api.jamful.social" },
      stdio: "ignore",
    });
    const m = JSON.parse(readFileSync(join(EXTENSION_DIR, ".output", "firefox-mv3", "manifest.json"), "utf8"));
    expect(m.manifest_version).toBe(3);
    for (const f of FORBIDDEN) expect(JSON.stringify(m.permissions)).not.toContain(`"${f}"`);
    expect(m.externally_connectable).toBeUndefined();
    const dcp = m.browser_specific_settings?.gecko?.data_collection_permissions;
    expect(dcp?.required).toEqual(["none"]);
    expect(dcp?.optional).toEqual(expect.arrayContaining(["browsingActivity"]));
  });

  test("wrangler.jsonc never enables dev flags; dev outbox is 404 when the flag is off", async () => {
    const cfg = readFileSync(join(REPO_ROOT, "apps", "worker", "wrangler.jsonc"), "utf8").replace(/\/\/.*$/gm, "");
    for (const flag of ["EMAIL_DEV_OUTBOX", "ALLOW_INSECURE_GAME_URLS", "DEV_RELAX_RATE_LIMITS"]) expect(cfg).not.toContain(flag);
    const r = await api(`/v2/dev/outbox?email=${encodeURIComponent("anyone@example.test")}`, { base: WORKER_NOFLAGS });
    expect(r.status).toBe(404);
    // ... and with the flag on it exists (sanity), but only returns codes that were sent.
    const r2 = await api(`/v2/dev/outbox?email=${encodeURIComponent(uniqEmail("never"))}`, { base: WORKER_DIRECT });
    expect(r2.status).toBe(404);
  });
});

test.describe("API contract and privacy", () => {
  test("v1 legacy routes answer with the inert shapes of spec 3.1", async () => {
    const u = await newApiUser();
    const t = u.token;
    expect((await api("/health")).body).toEqual({ ok: true });
    expect((await api("/feed", { token: t })).body).toEqual([]);
    expect((await api("/presence/heartbeat", { token: t, body: { game_id: "x" } })).body).toEqual({ ok: true });
    expect((await api("/presence/stop", { token: t, body: {} })).body).toEqual({ ok: true });
    expect((await api("/users/directory", { token: t })).body).toEqual({ users: [] });
    expect((await api(`/users/${u.id}/follow`, { method: "POST", token: t })).body).toEqual({ ok: true });
    expect((await api(`/users/${u.id}/follow`, { method: "DELETE", token: t })).body).toEqual({ ok: true });
    const games = await api("/games", { token: t });
    expect(games.status).toBe(200);
    expect(Array.isArray(games.body) || Array.isArray(games.body?.games)).toBe(true);
    expect((await api("/graph/status", { token: t })).status).toBe(200);
    // The v1 presence stub must not create v2 presence.
    const f = await newApiUser();
    await api("/v2/friends/requests", { token: f.token, body: { username: u.username } });
    await api(`/v2/friends/requests/${f.id}/accept`, { method: "POST", token: t });
    await api("/presence/heartbeat", { token: t, body: { game_id: "x", url: "https://game.example.com/" } });
    expect((await api("/v2/feed", { token: f.token })).body.entries).toEqual([]);
  });

  test("CORS preflight allows the spec's methods and exposes the refresh header", async () => {
    const res = await fetch(`${WORKER_DIRECT}/v2/me`, {
      method: "OPTIONS",
      headers: { Origin: "chrome-extension://abc", "Access-Control-Request-Method": "PATCH" },
    });
    expect(res.status).toBe(204);
    const methods = res.headers.get("access-control-allow-methods") ?? "";
    for (const m of ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]) expect(methods).toContain(m);
    const u = await newApiUser();
    const me = await api("/v2/me", { token: u.token, headers: { Origin: "https://jamful.social" } });
    expect(me.headers.get("x-jamful-access-token")).toBeTruthy();
    expect(me.headers.get("access-control-expose-headers")).toContain("X-Jamful-Access-Token");
    // Allowlist (retest of finding 11).
    const acao = async (origin?: string) => {
      const r = await api("/v2/me", { token: u.token, headers: origin ? { Origin: origin } : {} });
      return { status: r.status, acao: r.headers.get("access-control-allow-origin"), expose: r.headers.get("access-control-expose-headers") };
    };
    for (const allowed of ["https://jamful.localhost", `chrome-extension://${"a".repeat(32)}`, "moz-extension://1234-abcd", "safari-web-extension://ABC"]) {
      const r = await acao(allowed);
      expect(r.acao, `${allowed} allowed`).toBe(allowed);
      expect(r.status).toBe(200);
    }
    for (const denied of ["https://evil.example", "https://jamful.social.evil.example", "https://jamful.localhost.evil.example", "null", "https://localhost.evil.example"]) {
      const r = await acao(denied);
      expect(r.acao, `${denied} gets no ACAO`).toBeNull();
      expect(r.status, `${denied} is still processed`).toBe(200);
    }
    const none = await acao();
    expect(none.status).toBe(200);
    expect(none.acao).toBeNull();
    // Preflight from a denied origin carries no ACAO, so the browser blocks the real request.
    const pre = await fetch(`${WORKER_DIRECT}/v2/me`, {
      method: "OPTIONS",
      headers: { Origin: "https://evil.example", "Access-Control-Request-Method": "GET", "Access-Control-Request-Headers": "authorization" },
    });
    expect(pre.headers.get("access-control-allow-origin")).toBeNull();
    // Rate-limit header stays exposed for allowed origins.
    expect((await acao("https://jamful.localhost")).expose).toContain("Retry-After");
  });

  test("JSON body routes require Content-Type: application/json (cross-site simple POSTs rejected)", async () => {
    const REJECT = '{"error":"invalid_request","message":"Content-Type must be application/json."}';
    const raw = (path: string, headers: Record<string, string>, body?: string, token?: string) =>
      fetch(`${WORKER_DIRECT}${path}`, {
        method: "POST",
        headers: { ...headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body,
      });
    const email = uniqEmail("ctype");
    // The classic cross-site "simple" request: text/plain, no preflight.
    for (const ct of ["text/plain", "text/plain;charset=UTF-8", "application/x-www-form-urlencoded", "multipart/form-data; boundary=x", ""]) {
      const r = await raw("/v2/auth/email/start", ct ? { "Content-Type": ct, Origin: "https://evil.example" } : { Origin: "https://evil.example" }, JSON.stringify({ email }));
      expect(r.status, `content-type "${ct}"`).toBe(400);
      expect(await r.text()).toBe(REJECT);
    }
    // No-header fetch with a string body defaults to text/plain in Node; also try a Blob with no type.
    const noType = await fetch(`${WORKER_DIRECT}/v2/auth/email/verify`, { method: "POST", body: new Blob([JSON.stringify({ email, code: "123456" })]) });
    expect(noType.status).toBe(400);
    expect(await noType.text()).toBe(REJECT);
    // Parameters and case are ignored.
    for (const ct of ["application/json", "application/json; charset=utf-8", "Application/JSON", " application/json ;charset=UTF-8"]) {
      const r = await raw("/v2/auth/email/start", { "Content-Type": ct }, JSON.stringify({ email: uniqEmail("ok") }));
      expect(r.status, `content-type "${ct}"`).toBe(200);
    }
    // Look-alikes are rejected.
    for (const ct of ["application/jsonx", "application/json-patch+json", "text/json"]) {
      expect((await raw("/v2/auth/email/start", { "Content-Type": ct }, JSON.stringify({ email }))).status, ct).toBe(400);
    }
    // Authenticated JSON routes too.
    const u = await newApiUser();
    const hb = await raw("/v2/presence/heartbeat", { "Content-Type": "text/plain" }, JSON.stringify({ url: "https://game.example.com/" }), u.token);
    expect(hb.status).toBe(400);
    const patch = await fetch(`${WORKER_DIRECT}/v2/me/settings`, {
      method: "PATCH",
      headers: { Authorization: `Bearer ${u.token}`, "Content-Type": "text/plain" },
      body: JSON.stringify({ friend_requests: "invite_only" }),
    });
    expect(patch.status).toBe(400);
    expect((await api("/v2/me", { token: u.token })).body.settings.friend_requests).toBe("anyone");
    // Bodyless POSTs work without the header.
    const anon = await fetch(`${WORKER_DIRECT}/v2/auth/anonymous`, { method: "POST" });
    expect(anon.status).toBe(200);
    const reset = await raw("/v2/invites/reset", {}, undefined, u.token);
    expect(reset.status).toBe(200);
    expect((await raw("/v2/presence/stop", {}, undefined, u.token)).status).toBe(200);
    // v1 routes accept any content type (old installs).
    const v1 = await raw("/presence/heartbeat", { "Content-Type": "text/plain" }, JSON.stringify({ game_id: "x" }), u.token);
    expect(v1.status).toBe(200);
    expect(await v1.json()).toEqual({ ok: true });
    // Nothing was sent for the rejected attempts.
    expect(await outboxCode(email)).toBeNull();
  });

  test("no response ever contains an email address or another user's private fields", async () => {
    const email = uniqEmail("privacy");
    const A = await newApiUser();
    await verifyAndClaim(A, email, uniq("priv_"));
    const B = await newApiUser();
    const C = await newApiUser();
    await api("/v2/friends/requests", { token: B.token, body: { username: A.username } });
    await api(`/v2/friends/requests/${B.id}/accept`, { method: "POST", token: A.token });
    await api("/v2/friends/requests", { token: C.token, body: { username: A.username } });
    await api("/v2/friends/requests", { token: A.token, body: { username: uniq("nobody") } });
    await api("/v2/presence/heartbeat", { token: A.token, body: { url: "https://game.example.com/x?y=1", title: "G" } });
    const inv = (await api("/v2/invites/mine", { token: A.token })).body;

    const responses: Record<string, unknown> = {
      meA: (await api("/v2/me", { token: A.token })).body,
      friendsA: (await api("/v2/friends", { token: A.token })).body,
      friendsB: (await api("/v2/friends", { token: B.token })).body,
      friendsC: (await api("/v2/friends", { token: C.token })).body,
      feedB: (await api("/v2/feed", { token: B.token })).body,
      blocksA: (await api("/v2/blocks", { token: A.token })).body,
      invitePreview: (await api(`/v2/invites/${inv.code}`)).body,
      emailStart: (await api("/v2/auth/email/start", { body: { email } })).body,
      settings: (await api("/v2/me/settings", { method: "PATCH", token: A.token, body: { friend_requests: "anyone" } })).body,
    };
    const all = JSON.stringify(responses);
    expect(all).not.toContain(email);
    expect(all).not.toContain(email.split("@")[0]!);
    expect(all).not.toMatch(/email_hash|x_user_id|username_norm|friend_request_policy|code_hash|refresh/);
    expect(all).not.toContain("y=1");
    const previews = [
      ...(responses.friendsA as any).friends,
      ...(responses.friendsA as any).incoming.map((r: any) => r.user),
      ...(responses.friendsB as any).friends,
      ...(responses.friendsC as any).outgoing.map((r: any) => r.user),
      ...(responses.feedB as any).entries.map((e: any) => e.friend),
    ];
    expect(previews.length).toBeGreaterThanOrEqual(4);
    for (const p of previews) expect(Object.keys(p).sort()).toEqual(PREVIEW_KEYS);
    expect(Object.keys((responses.invitePreview as any).inviter).sort()).toEqual(["avatar_url", "username"]);
    expect(responses.emailStart).toEqual({ ok: true });
  });

  test("anonymous accounts, usernames, invites: formats and rules", async () => {
    const u = await newApiUser();
    expect(u.username).toMatch(GENERATED_USERNAME_PATTERN);
    const me = (await api("/v2/me", { token: u.token })).body;
    expect(me).toMatchObject({ username_is_generated: true, can_customize_username: false, settings: { friend_requests: "anyone" } });
    const claim = await api("/v2/me/username", { method: "PUT", token: u.token, body: { username: uniq("nov_") } });
    expect(claim.body.error).toBe("verification_required");
    expect((await api("/v2/usernames/check?name=abc")).status).toBe(401);
    const check = async (name: string) => (await api(`/v2/usernames/check?name=${encodeURIComponent(name)}`, { token: u.token })).body;
    expect(await check("ab")).toEqual({ available: false, reason: "invalid" });
    expect(await check("swift-otter-123")).toEqual({ available: false, reason: "invalid" });
    expect(await check("Admin")).toEqual({ available: false, reason: "reserved" });
    expect(await check("jamful_fan")).toEqual({ available: false, reason: "reserved" });
    expect(await check("supp0rt")).toEqual({ available: false, reason: "reserved" });
    expect((await check(uniq("free_"))).available).toBe(true);

    const inv = (await api("/v2/invites/mine", { token: u.token })).body;
    expect(inv.code).toMatch(/^[A-Za-z0-9]{16,}$/);
    expect(inv.url).toBe(`https://jamful.localhost/add/${inv.code}`);
    expect(Math.abs(inv.expires_at - (Date.now() + 7 * 86_400_000))).toBeLessThan(120_000);
    expect((await api("/v2/invites/mine", { token: u.token })).body.code, "invite is reused while live").toBe(inv.code);
    const self = await api(`/v2/invites/${inv.code}/accept`, { method: "POST", token: u.token });
    expect(self.body.error).toBe("cannot_add_self");

    // Delete cascades: invite and username are gone.
    expect((await api("/v2/me", { method: "DELETE", token: u.token })).status).toBe(200);
    expect((await api(`/v2/invites/${inv.code}`)).status).toBe(404);
    const other = await newApiUser();
    expect((await api("/v2/friends/requests", { token: other.token, body: { username: u.username } })).body.error).toBe("user_not_found");
  });

  test("presence URL validation and normalization (server side)", async () => {
    const A = await newApiUser();
    const F = await newApiUser();
    await api("/v2/friends/requests", { token: F.token, body: { username: A.username } });
    await api(`/v2/friends/requests/${F.id}/accept`, { method: "POST", token: A.token });
    const hb = (body: unknown, base = WORKER_DIRECT, token = A.token) => api("/v2/presence/heartbeat", { token, body, base });

    for (const bad of ["javascript:alert(1)", "ftp://x.example/", "data:text/html,hi", "not a url", "chrome://settings"]) {
      expect((await hb({ url: bad })).status, bad).toBe(400);
    }
    expect((await hb({ url: `https://x.example/${"a".repeat(600)}` })).status, "url over 512 chars").toBe(400);
    // http://localhost only with the dev flag.
    expect((await hb({ url: "http://localhost:4510/games/x" })).status).toBe(200);
    expect((await hb({ url: "http://example.com/game" })).status).toBe(400);
    const nf = await newApiUser(WORKER_NOFLAGS);
    expect((await hb({ url: "http://localhost:4510/games/x" }, WORKER_NOFLAGS, nf.token)).status).toBe(400);

    const ok = await hb({
      url: "https://Game.Example.com/Play/Level/?sid=abc#frag",
      title: "T".repeat(300),
      join_url: "https://evil.example/steal",
    });
    expect(ok.status).toBe(200);
    const feed = await pollUntil(
      async () => (await api("/v2/feed", { token: F.token })).body,
      (f) => f.entries?.[0]?.game?.url?.startsWith("https://game.example.com"),
      { message: "friend's feed shows the normalized https presence" },
    );
    expect(feed.entries).toHaveLength(1);
    expect(feed.entries[0].game.url).toBe("https://game.example.com/Play/Level");
    expect(feed.entries[0].game.name.length).toBeLessThanOrEqual(120);
    expect(feed.entries[0].join_url, "cross-origin join_url dropped").toBeNull();
    await hb({ url: "https://game.example.com/Play/Level", join_url: "https://game.example.com/Play/Level?room=1" });
    await new Promise((r) => setTimeout(r, 3_000));
    const feed2 = (await api("/v2/feed", { token: F.token })).body;
    test.info().annotations.push({ type: "same-origin join_url kept", description: String(feed2.entries[0]?.join_url) });
    expect((await api("/v2/presence/stop", { token: A.token, body: {} })).status).toBe(200);
    await pollUntil(async () => (await api("/v2/feed", { token: F.token })).body.entries, (e) => e.length === 0, {
      message: "presence gone after stop",
    });
  });

  test("rate limits (flags-off worker): friend requests per hour and anonymous accounts per IP", async () => {
    test.setTimeout(120_000);
    const created: string[] = [];
    const mk = async () => {
      const r = await api("/v2/auth/anonymous", { method: "POST", base: WORKER_NOFLAGS });
      return r;
    };
    const sender = (await mk()).body;
    const targets: string[] = [];
    for (let i = 0; i < MAX_FRIEND_REQUESTS_PER_HOUR + 1; i++) {
      const r = await mk();
      expect(r.status, `anonymous #${i + 2}`).toBe(200);
      targets.push(r.body.user.username);
    }
    let limited: any = null;
    for (const [i, name] of targets.entries()) {
      const r = await api("/v2/friends/requests", { token: sender.access_token, body: { username: name }, base: WORKER_NOFLAGS });
      if (r.status === 429) {
        limited = { i, body: r.body, retryAfter: r.headers.get("retry-after") };
        break;
      }
    }
    expect(limited, "friend request rate limit reached").not.toBeNull();
    expect(limited.i).toBe(MAX_FRIEND_REQUESTS_PER_HOUR);
    expect(limited.body.error).toBe("rate_limited");
    expect(typeof limited.body.message).toBe("string");

    let count = 2 + targets.length - 1; // accounts created so far on this worker in this test
    let anonLimitedAt: number | null = null;
    for (let i = 0; i < 40; i++) {
      const r = await mk();
      count++;
      if (r.status === 429) {
        anonLimitedAt = count;
        expect(r.body.error).toBe("rate_limited");
        break;
      }
      created.push(r.body.user.id);
    }
    expect(anonLimitedAt, "anonymous account creation is rate limited per IP").not.toBeNull();
    test.info().annotations.push({ type: "anonymous limit hit at account #", description: String(anonLimitedAt) });
    // Email recovery start is also limited, per email, without revealing whether an account exists.
    const email = uniqEmail("rl");
    const statuses: number[] = [];
    for (let i = 0; i < 7; i++) statuses.push((await api("/v2/auth/email/start", { body: { email }, base: WORKER_NOFLAGS })).status);
    expect(statuses).toContain(429);
    expect(await outboxCode(email, WORKER_NOFLAGS)).toBeNull();
  });
});
