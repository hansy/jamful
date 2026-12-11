import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";

const PROD = "https://api.jamful.social";
const LOCAL = "http://localhost";

async function corsFor(base: string, origin: string | null, method = "GET", path = "/health") {
  const headers: Record<string, string> = {};
  if (origin !== null) headers.Origin = origin;
  if (method === "OPTIONS") headers["Access-Control-Request-Method"] = "PATCH";
  const res = await SELF.fetch(`${base}${path}`, { method, headers });
  return res;
}

describe("CORS", () => {
  it.each([
    [PROD, "https://jamful.test"], // SITE_URL in tests
    [PROD, "chrome-extension://inokkjgpmlfdlojccnpcopcdfoghgffa"],
    [PROD, "moz-extension://2c1d1a5e-3c5e-4b7f-8d3a-4b6c8e0f1a2b"],
    [PROD, "safari-web-extension://ABCDEF12-3456-7890-ABCD-EF1234567890"],
    [LOCAL, "https://jamful.localhost"],
    [LOCAL, "http://localhost:5173"],
    [LOCAL, "http://127.0.0.1:3000"],
    [LOCAL, "https://jamful.test"],
  ])("on %s allows %s", async (base, origin) => {
    const res = await corsFor(base, origin);
    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe(origin);
    expect(res.headers.get("Access-Control-Expose-Headers")).toContain("X-Jamful-Access-Token");
    expect(res.headers.get("Vary")).toContain("Origin");
  });

  it.each([
    [PROD, "https://evil.com"],
    [PROD, "https://jamful.test.evil.com"],
    [PROD, "http://jamful.test"],
    [PROD, "https://jamful.localhost"],
    [PROD, "http://localhost:5173"],
    [PROD, "http://127.0.0.1:3000"],
    [PROD, "null"],
    [PROD, "chrome-extension://"],
    [PROD, "chrome-extension://abc/path"],
    [LOCAL, "https://evil.com"],
    [LOCAL, "null"],
    [LOCAL, "file://"],
  ])("on %s refuses %s (no allow-origin header, request still served)", async (base, origin) => {
    const res = await corsFor(base, origin);
    expect(res.status).toBe(200);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("requests without an Origin work and carry no allow-origin", async () => {
    for (const base of [PROD, LOCAL]) {
      const res = await corsFor(base, null);
      expect(res.status).toBe(200);
      expect(await res.json()).toEqual({ ok: true });
      expect(res.headers.get("Access-Control-Allow-Origin")).toBeNull();
    }
  });

  it("preflight works for allowed origins and is inert for others", async () => {
    const ok = await corsFor(PROD, "chrome-extension://inokkjgpmlfdlojccnpcopcdfoghgffa", "OPTIONS", "/v2/me/settings");
    expect(ok.status).toBe(204);
    expect(ok.headers.get("Access-Control-Allow-Origin")).toBe("chrome-extension://inokkjgpmlfdlojccnpcopcdfoghgffa");
    expect(ok.headers.get("Access-Control-Allow-Methods")).toBe("GET, POST, PUT, PATCH, DELETE, OPTIONS");
    expect(ok.headers.get("Access-Control-Allow-Headers")).toBe("Authorization, Content-Type");
    const site = await corsFor(PROD, "https://jamful.test", "OPTIONS", "/v2/invites/abc");
    expect(site.headers.get("Access-Control-Allow-Origin")).toBe("https://jamful.test");
    const bad = await corsFor(PROD, "https://evil.com", "OPTIONS", "/v2/me/settings");
    expect(bad.status).toBe(204);
    expect(bad.headers.get("Access-Control-Allow-Origin")).toBeNull();
  });

  it("error responses carry CORS for allowed origins", async () => {
    const res = await corsFor(PROD, "https://jamful.test", "GET", "/v2/me");
    expect(res.status).toBe(401);
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://jamful.test");
  });
});
