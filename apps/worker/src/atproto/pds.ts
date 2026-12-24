import type { AtprotoConfig } from "./config";

/** The few calls Jamful makes to its AT Protocol server (a PDS). */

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

type Call = { params?: Record<string, string>; body?: unknown; auth?: string };

export async function xrpc<T = unknown>(config: AtprotoConfig, method: string, call: Call = {}): Promise<T> {
  const query = call.params ? `?${new URLSearchParams(call.params)}` : "";
  const headers: Record<string, string> = {};
  if (call.auth) headers.Authorization = call.auth;
  if (call.body !== undefined) headers["Content-Type"] = "application/json";
  const response = await fetch(`${config.pdsUrl}/xrpc/${method}${query}`, {
    method: call.body === undefined ? "GET" : "POST",
    headers,
    body: call.body === undefined ? undefined : JSON.stringify(call.body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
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
