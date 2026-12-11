import { SELF } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { freshIp, newUser } from "./helpers";

async function raw(path: string, init: { method?: string; body?: string; contentType?: string | null; token?: string; origin?: string }) {
  const headers: Record<string, string> = { "CF-Connecting-IP": freshIp() };
  if (init.contentType) headers["Content-Type"] = init.contentType;
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  if (init.origin) headers.Origin = init.origin;
  const res = await SELF.fetch(`http://localhost${path}`, { method: init.method ?? "POST", headers, body: init.body });
  return { status: res.status, body: (await res.json()) as { error?: string; message?: string; ok?: boolean } };
}

describe("v2 JSON bodies require Content-Type: application/json", () => {
  const email = JSON.stringify({ email: "someone@example.com" });

  it.each([
    ["text/plain", "text/plain;charset=UTF-8"],
    ["form", "application/x-www-form-urlencoded"],
    ["multipart", "multipart/form-data; boundary=x"],
    ["missing", null],
  ])("rejects %s on an unauthenticated route", async (_label, contentType) => {
    const res = await raw("/v2/auth/email/start", { body: email, contentType, origin: "https://evil.com" });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: "invalid_request", message: "Content-Type must be application/json." });
  });

  it("accepts application/json with or without parameters", async () => {
    for (const contentType of ["application/json", "application/json; charset=utf-8", "Application/JSON"]) {
      const res = await raw("/v2/auth/email/start", { body: email, contentType });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
    }
  });

  it("applies to authenticated body routes too", async () => {
    const user = await newUser();
    const res = await raw("/v2/friends/requests", { body: JSON.stringify({ username: "x" }), contentType: "text/plain", token: user.token });
    expect(res.body.error).toBe("invalid_request");
    const settings = await raw("/v2/me/settings", { method: "PATCH", body: JSON.stringify({ friend_requests: "anyone" }), contentType: "text/plain", token: user.token });
    expect(settings.body.error).toBe("invalid_request");
  });

  it("bodyless POSTs don't need a Content-Type", async () => {
    const user = await newUser();
    expect((await raw("/v2/presence/stop", { token: user.token, contentType: null })).body).toEqual({ ok: true });
    expect((await raw("/v2/auth/anonymous", { contentType: null })).status).toBe(200);
  });

  it("legacy v1 routes keep accepting any Content-Type", async () => {
    const res = await raw("/auth/x/authorize-url", {
      body: JSON.stringify({ code_challenge: "cc", state: "st", redirect_uri: "https://inokkjgpmlfdlojccnpcopcdfoghgffa.chromiumapp.org/" }),
      contentType: "text/plain",
    });
    expect(res.status).toBe(200);
  });
});
