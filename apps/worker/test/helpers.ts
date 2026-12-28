import type { Me, SessionResponse } from "@jamful/shared";
import { SELF, env } from "cloudflare:test";
import { expect } from "vitest";
import { signAccessToken } from "../src/auth-jwt";

export const BASE = "http://localhost";

let ipCounter = 0;
/** A fresh fake client IP so per-IP rate limits don't interfere across tests. */
export function freshIp(): string {
  ipCounter += 1;
  return `10.${(ipCounter >> 16) & 255}.${(ipCounter >> 8) & 255}.${ipCounter & 255}`;
}

export type ApiResult<T = any> = { status: number; body: T & { error?: string; message?: string }; headers: Headers };

export async function api<T = any>(
  method: string,
  path: string,
  options: { token?: string; body?: unknown; ip?: string; base?: string; headers?: Record<string, string> } = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { ...(options.headers ?? {}) };
  if (options.token) headers.Authorization = `Bearer ${options.token}`;
  if (options.body !== undefined) headers["Content-Type"] = "application/json";
  headers["CF-Connecting-IP"] = options.ip ?? freshIp();
  const response = await SELF.fetch(`${options.base ?? BASE}${path}`, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const text = await response.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: response.status, body, headers: response.headers };
}

export type TestUser = { token: string; me: Me; id: string };

/** Someone signed up with an email code, which is the way tests can. */
export async function newUser(email = freshEmail()): Promise<TestUser> {
  expect((await api("POST", "/v2/auth/email/start", { body: { email } })).status).toBe(200);
  const code = await outboxCode(email);
  const res = await api<SessionResponse>("POST", "/v2/auth/email/verify", { body: { email, code } });
  expect(res.status).toBe(200);
  return { token: res.body.access_token, me: res.body.user, id: res.body.user.id };
}

/** An account with no way to sign in, as `POST /v2/auth/anonymous` once made, and its token. */
export async function anonymousUser(): Promise<TestUser> {
  const id = `usr_${crypto.randomUUID()}`;
  const name = uniqueName("anon");
  await env.JAMFUL_D1.prepare(
    `INSERT INTO users (id, username, username_norm, created_at, updated_at, last_login_at) VALUES (?, ?, ?, 1, 1, 1)`,
  )
    .bind(id, name, name)
    .run();
  const token = await signAccessToken({ sub: id }, env.JWT_SECRET);
  return { token, me: { id, username: name } as Me, id };
}

let emailCounter = 0;
export function freshEmail(): string {
  emailCounter += 1;
  return `user${emailCounter}-${crypto.randomUUID().slice(0, 8)}@example.com`;
}

export async function outboxCode(email: string): Promise<string> {
  const res = await api<{ code: string }>("GET", `/v2/dev/outbox?email=${encodeURIComponent(email)}`);
  expect(res.status).toBe(200);
  return res.body.code;
}

export async function claimUsername(user: TestUser, username: string): Promise<ApiResult<Me>> {
  return api<Me>("PUT", "/v2/me/username", { token: user.token, body: { username } });
}

export async function friendCode(user: TestUser): Promise<string> {
  const res = await api<{ code: string }>("GET", "/v2/friend-code", { token: user.token });
  expect(res.status).toBe(200);
  return res.body.code;
}

export async function addByCode(user: TestUser, code: string): Promise<ApiResult> {
  return api("POST", "/v2/friends", { token: user.token, body: { code } });
}

export async function befriend(a: TestUser, b: TestUser): Promise<void> {
  expect((await addByCode(b, await friendCode(a))).status).toBe(200);
}

export function uniqueName(prefix = "u"): string {
  return `${prefix}${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`.slice(0, 18);
}

export { env };

/** Puts this many new games on the approved list, in the order Random game goes through them. */
export async function approveGames(count: number): Promise<string[]> {
  const urls = Array.from({ length: count }, (_, i) => `https://approved-${String(i).padStart(3, "0")}.example`);
  await env.JAMFUL_D1.prepare(
    `INSERT INTO games (url, title, status, shuffle) SELECT value, value, 'approved', key FROM json_each(?)`,
  )
    .bind(JSON.stringify(urls))
    .run();
  return urls;
}
