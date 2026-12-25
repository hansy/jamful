import type { AtprotoConfig } from "./config";

/** The few calls Jamful makes to AT Protocol servers (PDSs). */

export class PdsError extends Error {
  constructor(
    readonly method: string,
    readonly status: number,
    /** The error name from the server, such as `HandleNotAvailable`. */
    readonly error: string,
    message: string,
  ) {
    super(`${method} ${status} ${error}: ${message}`);
  }
}

const TIMEOUT_MS = 15_000;

/** Carries a call to a server: Jamful's own, or the one behind someone's own account. */
export type Send = (path: string, init: RequestInit) => Promise<Response>;

export const jamfulPds =
  (config: AtprotoConfig): Send =>
  (path, init) =>
    fetch(`${config.pdsUrl}${path}`, { ...init, signal: AbortSignal.timeout(TIMEOUT_MS) });

type Call = { params?: Record<string, string>; body?: unknown; auth?: string };

export async function xrpc<T = unknown>(send: Send, method: string, call: Call = {}): Promise<T> {
  const query = call.params ? `?${new URLSearchParams(call.params)}` : "";
  const headers: Record<string, string> = {};
  if (call.auth) headers.Authorization = call.auth;
  if (call.body !== undefined) headers["Content-Type"] = "application/json";
  const response = await send(`/xrpc/${method}${query}`, {
    method: call.body === undefined ? "GET" : "POST",
    headers,
    body: call.body === undefined ? undefined : JSON.stringify(call.body),
  });
  const text = await response.text();
  let json: Record<string, unknown> = {};
  try {
    json = text ? JSON.parse(text) : {};
  } catch {
    // A proxy's HTML error page. The status says enough.
  }
  if (!response.ok) {
    throw new PdsError(method, response.status, String(json.error ?? "Unknown"), String(json.message ?? ""));
  }
  return json as T;
}

export function adminAuth(config: AtprotoConfig): string {
  return `Basic ${btoa(`admin:${config.adminPassword}`)}`;
}

/** True when the server refused the name itself, so another one may work. */
export function isHandleRefused(error: unknown): boolean {
  if (!(error instanceof PdsError) || error.status !== 400) return false;
  return (
    error.error === "HandleNotAvailable" ||
    error.error === "InvalidHandle" ||
    /^Handle already taken/.test(error.message.split(": ").slice(1).join(": "))
  );
}
