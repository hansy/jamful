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

  it("applies to authenticated body routes too", async () => {
    const user = await newUser();
    const res = await raw("/v2/friends", { body: JSON.stringify({ code: "K7M2QX" }), contentType: "text/plain", token: user.token });
    expect(res.body.error).toBe("invalid_request");
    const name = await raw("/v2/me/username", { method: "PUT", body: JSON.stringify({ username: "someone_new" }), contentType: "text/plain", token: user.token });
    expect(name.body.error).toBe("invalid_request");
  });
});
