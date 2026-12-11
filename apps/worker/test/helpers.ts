import type { Me, SessionResponse } from "@jamful/shared";
import { SELF, env } from "cloudflare:test";
import { expect } from "vitest";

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

export async function newUser(): Promise<TestUser> {
  const res = await api<SessionResponse>("POST", "/v2/auth/anonymous");
  expect(res.status).toBe(200);
  return { token: res.body.access_token, me: res.body.user, id: res.body.user.id };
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

export async function verifyEmail(user: TestUser, email = freshEmail()): Promise<Me> {
  const start = await api("POST", "/v2/me/email/start", { token: user.token, body: { email } });
  expect(start.status).toBe(200);
  const code = await outboxCode(email);
  const res = await api<Me>("POST", "/v2/me/email/verify", { token: user.token, body: { email, code } });
  expect(res.status).toBe(200);
  return res.body;
}

export async function claimUsername(user: TestUser, username: string): Promise<ApiResult<Me>> {
  return api<Me>("PUT", "/v2/me/username", { token: user.token, body: { username } });
}

/** Makes two users friends through a request + accept. */
export async function befriend(a: TestUser, b: TestUser): Promise<void> {
  const sent = await api("POST", "/v2/friends/requests", { token: a.token, body: { username: b.me.username } });
  expect(sent.status).toBe(200);
  if (sent.body.status === "accepted") return;
  const accepted = await api("POST", `/v2/friends/requests/${a.id}/accept`, { token: b.token });
  expect(accepted.status).toBe(200);
}

export function uniqueName(prefix = "u"): string {
  return `${prefix}${crypto.randomUUID().replace(/-/g, "").slice(0, 10)}`.slice(0, 20);
}

export { env };
