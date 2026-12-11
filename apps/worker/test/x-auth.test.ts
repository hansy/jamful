import type { Me, SessionResponse } from "@jamful/shared";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { api, env, newUser } from "./helpers";

const REDIRECT = "https://inokkjgpmlfdlojccnpcopcdfoghgffa.chromiumapp.org/cb";

let xProfile = { id: "x-1", name: "X One", username: "XOne_Handle", profile_image_url: "https://pbs.twimg.com/a.jpg" };
let tokenRequests: URLSearchParams[] = [];

beforeEach(() => {
  tokenRequests = [];
  const realFetch = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith("https://api.x.com/2/oauth2/token")) {
      tokenRequests.push(new URLSearchParams(String(init?.body ?? "")));
      return Response.json({ access_token: "x-access", refresh_token: "should-be-ignored", scope: "users.read tweet.read" });
    }
    if (url.startsWith("https://api.x.com/2/users/me")) {
      return Response.json({ data: xProfile });
    }
    return realFetch(input, init);
  });
});

afterEach(() => {
  vi.restoreAllMocks();
});

async function xToken(token?: string) {
  return api<SessionResponse>("POST", "/v2/auth/x/token", {
    token,
    body: { code: "c", code_verifier: "v".repeat(43), redirect_uri: REDIRECT },
  });
}

describe("X sign-in and linking", () => {
  it("creates a new X-linked user with a generated username, then signs back in", async () => {
    xProfile = { ...xProfile, id: `x-${crypto.randomUUID()}` };
    const first = await xToken();
    expect(first.status).toBe(200);
    expect(first.body.user.username_is_generated).toBe(true);
    expect(first.body.user.verified.x_username).toBe("XOne_Handle");
    expect(first.body.user.can_customize_username).toBe(true);
    expect(first.body.user.avatar_url).toBe("https://pbs.twimg.com/a.jpg");
    expect(tokenRequests).toHaveLength(1);

    const again = await xToken();
    expect(again.body.user.id).toBe(first.body.user.id);

    // Recovery: an anonymous caller signing in with a linked X gets the linked account.
    const anon = await newUser();
    const recovered = await xToken(anon.token);
    expect(recovered.body.user.id).toBe(first.body.user.id);
  });

  it("links X to the signed-in caller", async () => {
    xProfile = { ...xProfile, id: `x-${crypto.randomUUID()}`, username: "linker" };
    const user = await newUser();
    const res = await xToken(user.token);
    expect(res.status).toBe(200);
    expect(res.body.user.id).toBe(user.id);
    expect(res.body.user.verified.x_username).toBe("linker");
    const me = await api<Me>("GET", "/v2/me", { token: user.token });
    expect(me.body.can_customize_username).toBe(true);
  });

  it("never stores X tokens", async () => {
    xProfile = { ...xProfile, id: `x-${crypto.randomUUID()}` };
    await xToken();
    const tables = await env.JAMFUL_D1.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all<{ name: string }>();
    const names = tables.results.map((t) => t.name);
    expect(names).not.toContain("oauth_credentials");
    for (const name of names.filter((n) => !n.startsWith("_cf") && !n.startsWith("sqlite") && n !== "d1_migrations")) {
      const dump = JSON.stringify((await env.JAMFUL_D1.prepare(`SELECT * FROM "${name}"`).all()).results);
      expect(dump).not.toContain("x-access");
      expect(dump).not.toContain("should-be-ignored");
    }
  });

  it("v1 /auth/x/token keeps the old response shape", async () => {
    xProfile = { ...xProfile, id: `x-${crypto.randomUUID()}`, username: "legacy_user" };
    const res = await api("POST", "/auth/x/token", { body: { code: "c", code_verifier: "v".repeat(43), redirect_uri: REDIRECT } });
    expect(res.status).toBe(200);
    expect(res.body.token_type).toBe("Bearer");
    expect(res.body.x_username).toBe("legacy_user");
    expect(res.body.user.x_user_id).toBe(xProfile.id);
    expect(res.body.graph_sync.status).toBe("never");
    expect((await api("GET", "/v2/me", { token: res.body.access_token })).status).toBe(200);
  });

  it("maps X failures to x_auth_failed", async () => {
    vi.restoreAllMocks();
    vi.spyOn(globalThis, "fetch").mockImplementation(async () => new Response("nope", { status: 400 }));
    const res = await xToken();
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("x_auth_failed");
  });
});
