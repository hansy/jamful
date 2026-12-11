import { describe, expect, it } from "vitest";
import { SignJWT } from "jose";
import { api, newUser } from "./helpers";

/** A token shaped like the ones v1 issued (xid/name/av claims), signed with the test secret. */
async function v1Token(sub: string): Promise<string> {
  return new SignJWT({ xid: "x123", name: "Old User", av: "" })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(sub)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode("test-jwt-secret-not-for-production"));
}

describe("legacy v1 routes", () => {
  it("health stays", async () => {
    expect((await api("GET", "/health")).body).toEqual({ ok: true });
  });

  it("return valid empty shapes for old installs", async () => {
    const token = await v1Token("usr_legacy");
    expect((await api("GET", "/feed", { token })).body).toEqual([]);
    expect((await api("POST", "/presence/heartbeat", { token, body: { game_id: "beatbackgame.com" } })).body).toEqual({ ok: true });
    expect((await api("POST", "/presence/stop", { token })).body).toEqual({ ok: true });
    expect((await api("GET", "/users/directory?q=a", { token })).body).toEqual({ users: [] });
    expect((await api("POST", "/users/usr_someone/follow", { token })).body).toEqual({ ok: true });
    expect((await api("DELETE", "/users/usr_someone/follow", { token })).body).toEqual({ ok: true });
    const games = await api("GET", "/games", { token });
    expect(Array.isArray(games.body)).toBe(true);
    expect(games.body.length).toBeGreaterThan(0);
    const status = await api("GET", "/graph/status", { token });
    expect(status.body).toEqual({ status: "never", last_synced_at: null, error_message: null, active_run: null, last_run: null });
    const resync = await api("POST", "/graph/resync", { token });
    expect(resync.status).toBe(410);
    expect(resync.body.error).toBe("graph_sync_removed");
  });

  it("still require a token", async () => {
    expect((await api("GET", "/feed")).status).toBe(401);
    expect((await api("POST", "/presence/heartbeat", { body: {} })).status).toBe(401);
  });

  it("v1 heartbeats store nothing", async () => {
    const user = await newUser();
    const token = await v1Token(user.id);
    await api("POST", "/presence/heartbeat", { token, body: { game_id: "beatbackgame.com" } });
    const { env } = await import("./helpers");
    const row = await env.JAMFUL_D1.prepare("SELECT 1 FROM presence_current WHERE user_id = ?").bind(user.id).first();
    expect(row).toBeNull();
  });

  it("v1 tokens (with xid) authenticate v2 routes", async () => {
    const user = await newUser();
    const token = await v1Token(user.id);
    expect((await api("GET", "/v2/me", { token })).body.id).toBe(user.id);
  });

  it("authorize-url uses minimal X scopes on both versions", async () => {
    for (const path of ["/auth/x/authorize-url", "/v2/auth/x/authorize-url"]) {
      const res = await api("POST", path, {
        body: { code_challenge: "cc", state: "st", redirect_uri: "https://inokkjgpmlfdlojccnpcopcdfoghgffa.chromiumapp.org/cb" },
      });
      expect(res.status).toBe(200);
      const scope = new URL(res.body.authorization_url).searchParams.get("scope");
      expect(scope).toBe("users.read tweet.read");
      const bad = await api("POST", path, { body: { code_challenge: "cc", state: "st", redirect_uri: "https://evil.com/cb" } });
      expect(bad.status).toBe(400);
    }
  });

  it("CORS allows the v2 methods", async () => {
    const { SELF } = await import("cloudflare:test");
    const res = await SELF.fetch("http://localhost/v2/me/settings", {
      method: "OPTIONS",
      headers: { Origin: "https://jamful.localhost", "Access-Control-Request-Method": "PATCH" },
    });
    expect(res.status).toBe(204);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://jamful.localhost");
    expect(res.headers.get("Access-Control-Allow-Methods")).toBe("GET, POST, PUT, PATCH, DELETE, OPTIONS");
    expect(res.headers.get("Access-Control-Expose-Headers")).toContain("X-Jamful-Access-Token");
  });

  it("unknown routes are not_found", async () => {
    const res = await api("GET", "/v2/nope");
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("not_found");
  });
});
