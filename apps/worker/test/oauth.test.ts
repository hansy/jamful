import type { OAuthProvider, OAuthStartResponse, SessionResponse } from "@jamful/shared";
import { SELF } from "cloudflare:test";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BASE, anonymousUser, api, env, freshEmail, newUser } from "./helpers";

type Claims = Record<string, unknown>;
let claims: Claims = {};
let xId = "";
let xName = "";
let nonce = "";

const b64 = (value: unknown) => btoa(JSON.stringify(value)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

beforeEach(() => {
  claims = { sub: crypto.randomUUID() };
  xId = crypto.randomUUID();
  xName = `x_${xId.slice(0, 8)}`;
  const realFetch = globalThis.fetch;
  vi.spyOn(globalThis, "fetch").mockImplementation(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = input instanceof Request ? input.url : String(input);
    if (url === "https://oauth2.googleapis.com/token") {
      const token = {
        iss: "https://accounts.google.com",
        aud: "test-google-client",
        exp: Math.floor(Date.now() / 1000) + 300,
        nonce,
        ...claims,
      };
      return Response.json({ id_token: `h.${b64(token)}.s`, access_token: "google-access" });
    }
    if (url === "https://api.x.com/2/oauth2/token") return Response.json({ access_token: "x-access", refresh_token: "x-refresh" });
    if (url.startsWith("https://api.x.com/2/users/me")) {
      return Response.json({ data: { id: xId, name: "X", username: xName } });
    }
    return realFetch(input, init);
  });
});

afterEach(() => vi.restoreAllMocks());

async function challengeOf(verifier: string): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  return btoa(String.fromCharCode(...digest)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

async function start(provider: OAuthProvider, token?: string) {
  const verifier = crypto.randomUUID() + crypto.randomUUID();
  const res = await api<OAuthStartResponse>("POST", "/auth/oauth/start", {
    token,
    body: { provider, claim_challenge: await challengeOf(verifier) },
  });
  expect(res.status).toBe(200);
  nonce = res.body.flow;
  return { verifier, flow: res.body.flow, url: new URL(res.body.authorization_url) };
}

async function callback(provider: OAuthProvider, query: Record<string, string>) {
  const res = await SELF.fetch(`${BASE}/auth/oauth/${provider}/callback?${new URLSearchParams(query)}`, {
    redirect: "manual",
  });
  expect(res.status).toBe(302);
  const url = new URL(res.headers.get("Location")!);
  expect(url.origin + url.pathname).toBe("https://jamful.test/signed-in");
  expect(url.search).toBe("");
  return Object.fromEntries(new URLSearchParams(url.hash.slice(1)));
}

const claim = (flow: string, code: string, claim_verifier: string, token?: string) =>
  api<SessionResponse>("POST", "/auth/oauth/claim", { token, body: { flow, code, claim_verifier } });

/** `began` differs when an anonymous account was only made on the way. */
async function signIn(provider: OAuthProvider, token?: string, began: string | null = token ?? null) {
  const started = await start(provider, began ?? undefined);
  const done = await callback(provider, { state: started.flow, code: "c" });
  return claim(started.flow, done.code ?? "", started.verifier, token);
}

describe("signing in with Google or X", () => {
  it.each(["google", "x"] as const)("%s makes an account, then signs back in to it", async (provider) => {
    const first = await signIn(provider);
    expect(first.status).toBe(200);
    const again = await signIn(provider);
    expect(again.body.user.id).toBe(first.body.user.id);
  });

  it.each(["google", "x"] as const)("%s signs up an anonymous account, and later ones go into it", async (provider) => {
    const [first, second, stranger] = [await anonymousUser(), await anonymousUser(), await anonymousUser()];
    const made = await signIn(provider, first.token);
    expect(made.body).toMatchObject({ created: true, user: { id: first.id, anonymous: false } });
    expect(made.body.user.username).toBe(provider === "x" ? xName.replace("_", "-") : first.me.username);
    const again = await signIn(provider, second.token, null);
    expect(again.body).toMatchObject({ created: false, user: { id: first.id } });
    expect((await api("GET", "/me", { token: second.token })).status).toBe(401);
    // Only whoever started it can finish it.
    const other = await start(provider, stranger.token);
    const { code } = await callback(provider, { state: other.flow, code: "c" });
    expect((await claim(other.flow, code!, other.verifier)).body.error).toBe("sign_in_failed");
  });

  it("keeps the X username, and never stores X's tokens", async () => {
    const { body } = await signIn("x");
    expect(body.user).toMatchObject({ username: xName.replace("_", "-"), username_is_generated: false, verified: { x_username: xName } });
    const tables = await env.JAMFUL_D1.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all<{ name: string }>();
    for (const { name } of tables.results.filter((t) => !/^(_cf|sqlite|d1_migrations)/.test(t.name))) {
      const rows = JSON.stringify((await env.JAMFUL_D1.prepare(`SELECT * FROM "${name}"`).all()).results);
      expect(rows).not.toMatch(/x-access|x-refresh/);
    }
  });

  it("asks Google with PKCE, a nonce and only the address", async () => {
    const { url, flow } = await start("google");
    expect(url.origin).toBe("https://accounts.google.com");
    expect(url.searchParams.get("scope")).toBe("openid email");
    expect(url.searchParams.get("code_challenge_method")).toBe("S256");
    expect(url.searchParams.get("nonce")).toBe(flow);
    expect(url.searchParams.get("redirect_uri")).toBe(`${BASE}/auth/oauth/google/callback`);
  });

  it("needs both the starter's verifier and the browser's code, once", async () => {
    const { flow, verifier } = await start("google");
    const { code } = await callback("google", { state: flow, code: "c" });
    expect((await claim(flow, code!, "someone-else")).body.error).toBe("sign_in_failed");
    expect((await claim(flow, "guess", verifier)).body.error).toBe("sign_in_failed");
    expect((await claim(flow, code!, verifier)).status).toBe(200);
    expect((await claim(flow, code!, verifier)).body.error).toBe("sign_in_failed");
  });

  it("adds only Bluesky to an account", async () => {
    const user = await newUser();
    for (const provider of ["google", "x"]) {
      const res = await api("POST", "/auth/oauth/start", {
        token: user.token,
        body: { provider, claim_challenge: await challengeOf("v") },
      });
      expect(res.body.error, provider).toBe("invalid_request");
    }
    // Nor can someone signed in collect a flow that was started signed out.
    const { flow, verifier } = await start("google");
    const { code } = await callback("google", { state: flow, code: "c" });
    expect((await claim(flow, code!, verifier, user.token)).body.error).toBe("sign_in_failed");
  });

  it("reports a cancelled, unknown or repeated return", async () => {
    const { flow } = await start("x");
    expect(await callback("x", { state: flow, error: "access_denied" })).toEqual({ error: "cancelled" });
    expect(await callback("x", { state: "nope", code: "c" })).toEqual({ error: "failed" });
    const other = await start("google");
    await callback("google", { state: other.flow, code: "c" });
    expect(await callback("google", { state: other.flow, code: "c" })).toEqual({ error: "failed" });
  });

  it.each([
    ["another app", { aud: "someone-else" }],
    ["another sign-in", { nonce: "other" }],
    ["another issuer", { iss: "https://evil.example" }],
    ["the past", { exp: 1 }],
  ])("refuses a Google token from %s", async (_name, bad) => {
    claims = { ...claims, ...bad };
    const { flow } = await start("google");
    expect(await callback("google", { state: flow, code: "c" })).toEqual({ error: "failed" });
  });

  it("finds the account made with an email code when Google runs the mailbox", async () => {
    const email = `${crypto.randomUUID()}@gmail.com`;
    const user = await newUser(email);
    claims = { ...claims, email, email_verified: true };
    const res = await signIn("google");
    expect(res.body.user.id).toBe(user.id);
  });

  it("does not hand over an account for an address Google doesn't run", async () => {
    const email = freshEmail();
    const user = await newUser(email);
    claims = { ...claims, email, email_verified: true };
    expect((await signIn("google")).body.error).toBe("email_in_use");
    claims = { ...claims, email, email_verified: false };
    const separate = await signIn("google");
    expect(separate.body.user.id).not.toBe(user.id);
    expect(separate.body.user.verified.email).toBe(false);
  });

  it("stores no token", async () => {
    const { flow } = await start("google");
    await callback("google", { state: flow, code: "c" });
    const rows = [
      ...(await env.JAMFUL_D1.prepare("SELECT * FROM oauth_flows").all()).results,
      ...(await env.JAMFUL_D1.prepare("SELECT * FROM users").all()).results,
    ];
    expect(JSON.stringify(rows)).not.toMatch(/google-access/);
  });
});
