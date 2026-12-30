import { ACCESS_TOKEN_REFRESH_HEADER, type ApiErrorCode } from "@jamful/shared";

const STATUS_BY_CODE: Record<ApiErrorCode, number> = {
  unauthorized: 401,
  invalid_request: 400,
  not_found: 404,
  rate_limited: 429,
  misconfigured: 503,
  username_invalid: 400,
  username_reserved: 409,
  username_taken: 409,
  username_change_too_soon: 409,
  user_not_found: 404,
  cannot_add_self: 400,
  friend_code_not_found: 404,
  email_invalid: 400,
  email_in_use: 409,
  code_invalid: 400,
  code_expired: 400,
  x_account_in_use: 409,
  google_account_in_use: 409,
  bluesky_account_in_use: 409,
  handle_not_found: 404,
  only_sign_in: 409,
  sign_in_failed: 400,
  library_full: 409,
  cannot_follow_self: 400,
  too_many_follows: 409,
  squad_full: 409,
  not_in_squad: 409,
  not_friends: 403,
  internal_error: 500,
};

const DEFAULT_MESSAGES: Partial<Record<ApiErrorCode, string>> = {
  unauthorized: "Sign in to continue.",
  invalid_request: "The request was not valid.",
  not_found: "Not found.",
  rate_limited: "Too many attempts. Try again later.",
  misconfigured: "Jamful is temporarily unavailable. Try again later.",
  internal_error: "Something went wrong. Try again.",
};

/** Throw from any handler to answer with `{ error, message }`. */
export class ApiError extends Error {
  readonly code: ApiErrorCode;
  readonly status: number;
  readonly headers: Record<string, string>;

  constructor(code: ApiErrorCode, message?: string, headers: Record<string, string> = {}) {
    super(message ?? DEFAULT_MESSAGES[code] ?? code);
    this.code = code;
    this.status = STATUS_BY_CODE[code];
    this.headers = headers;
  }
}

const EXTENSION_ORIGIN_PATTERN = /^(chrome-extension|moz-extension|safari-web-extension):\/\/[A-Za-z0-9._-]+$/;

function originOf(url: string | undefined): string | null {
  if (!url) return null;
  try {
    return new URL(url).origin;
  } catch {
    return null;
  }
}

/**
 * Origins allowed to read API responses from a browser page:
 * - the configured SITE_URL origin (https://jamful.social in production),
 * - browser-extension origins (any id: Firefox ids are random per install),
 * - http(s) localhost / 127.0.0.1 / [::1] / *.localhost origins, only when the
 *   request itself arrived on a local dev host.
 * The API uses bearer tokens, never cookies, so CORS is not an auth boundary;
 * this just stops arbitrary websites from reading responses.
 */
export function isAllowedOrigin(origin: string, request: Request, env: Env): boolean {
  if (EXTENSION_ORIGIN_PATTERN.test(origin)) return true;
  const site = originOf(optionalVar(env, "SITE_URL") ?? "https://jamful.social");
  if (site && origin === site) return true;
  let parsed: URL;
  try {
    parsed = new URL(origin);
  } catch {
    return false;
  }
  if (parsed.origin !== origin || (parsed.protocol !== "http:" && parsed.protocol !== "https:")) return false;
  return isLocalHostname(parsed.hostname) && isLocalRequest(request);
}

/**
 * CORS headers for a response. The allow-origin header is set only for an
 * allowed Origin. Requests without an Origin (extension background fetches,
 * curl) need no CORS headers and are served normally.
 */
export function corsHeaders(request: Request, env: Env): Record<string, string> {
  const headers: Record<string, string> = {
    "Access-Control-Allow-Methods": "GET, POST, PUT, PATCH, DELETE, OPTIONS",
    "Access-Control-Allow-Headers": "Authorization, Content-Type",
    "Access-Control-Expose-Headers": `${ACCESS_TOKEN_REFRESH_HEADER}, Retry-After`,
    "Access-Control-Max-Age": "86400",
    Vary: "Origin",
  };
  const origin = request.headers.get("Origin");
  if (origin && isAllowedOrigin(origin, request, env)) {
    headers["Access-Control-Allow-Origin"] = origin;
  }
  return headers;
}

export function json(data: unknown, status = 200, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", ...headers },
  });
}

export function errorResponse(error: ApiError): Response {
  return json({ error: error.code, message: error.message }, error.status, error.headers);
}

/** Adds CORS headers to a response produced anywhere in the worker. */
export function withCors(response: Response, request: Request, env: Env): Response {
  const next = new Response(response.body, response);
  for (const [key, value] of Object.entries(corsHeaders(request, env))) {
    next.headers.set(key, value);
  }
  return next;
}

/**
 * Parses a JSON object body or throws `invalid_request`.
 *
 * It also requires `Content-Type: application/json`. That makes a
 * cross-site caller send a CORS preflight, so another site can't fire a
 * "simple" text/plain POST at routes such as `/auth/email/start`.
 */
export async function readJsonObject(request: Request): Promise<Record<string, unknown>> {
  const mediaType = (request.headers.get("Content-Type") ?? "").split(";")[0]!.trim().toLowerCase();
  if (mediaType !== "application/json") {
    throw new ApiError("invalid_request", "Content-Type must be application/json.");
  }
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    throw new ApiError("invalid_request", "Request body must be JSON.");
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new ApiError("invalid_request", "Request body must be a JSON object.");
  }
  return body as Record<string, unknown>;
}

/** Where a page of people starts: after this username. */
export function afterParam(url: URL): string {
  const after = url.searchParams.get("after") ?? "";
  if (after.length > 64) throw new ApiError("invalid_request", "Unknown page.");
  return after.toLowerCase();
}

/** What to look for in usernames. Empty finds everyone. */
export function searchParam(url: URL): string {
  const words = url.searchParams.get("q") ?? "";
  if (words.length > 64) throw new ApiError("invalid_request", "That search is too long.");
  return words.trim().toLowerCase();
}

export function requireString(
  body: Record<string, unknown>,
  key: string,
  maxLength = 1024,
): string {
  const value = body[key];
  if (typeof value !== "string" || value.length === 0 || value.length > maxLength) {
    throw new ApiError("invalid_request", `${key} is required.`);
  }
  return value;
}

export function optionalString(
  body: Record<string, unknown>,
  key: string,
): string | undefined {
  const value = body[key];
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "string") {
    throw new ApiError("invalid_request", `${key} must be a string.`);
  }
  return value;
}

/** Who to count requests by. A home gets a whole /64 of IPv6 addresses to use as it likes, so those count as one. */
export function clientIp(request: Request): string {
  const ip = request.headers.get("CF-Connecting-IP")?.trim().toLowerCase() || "unknown";
  if (!ip.includes(":")) return ip;
  const [before = "", after] = ip.split("::");
  const start = before ? before.split(":") : [];
  const end = after ? after.split(":") : [];
  const groups = after === undefined ? start : [...start, ...Array<string>(Math.max(0, 8 - start.length - end.length)).fill("0"), ...end];
  return `${groups.slice(0, 4).map((group) => group.replace(/^0+(?=.)/, "")).join(":")}::/64`;
}

const LOCAL_HOSTS = new Set(["localhost", "127.0.0.1", "[::1]"]);

function isLocalHostname(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return LOCAL_HOSTS.has(host) || host.endsWith(".localhost");
}

/**
 * Dev-only flags (`EMAIL_DEV_OUTBOX`, `ALLOW_INSECURE_GAME_URLS`,
 * `DEV_RELAX_RATE_LIMITS`) take effect only when the var is exactly "1" AND the
 * request arrived on a local host. Production is served on api.jamful.social,
 * so setting one of these vars there by mistake still does nothing.
 */
export function devFlag(env: Env, request: Request, name: DevFlagName): boolean {
  const value = (env as unknown as Record<string, unknown>)[name];
  if (value !== "1") return false;
  return isLocalRequest(request);
}

/** True when the request arrived on a local dev host (never true on api.jamful.social). */
export function isLocalRequest(request: Request): boolean {
  try {
    return isLocalHostname(new URL(request.url).hostname);
  } catch {
    return false;
  }
}

export type DevFlagName = "EMAIL_DEV_OUTBOX" | "ALLOW_INSECURE_GAME_URLS" | "DEV_RELAX_RATE_LIMITS";

export function optionalVar(env: Env, name: string): string | undefined {
  const value = (env as unknown as Record<string, unknown>)[name];
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

export function requireVar(env: Env, name: string): string {
  const value = optionalVar(env, name);
  if (!value) {
    console.error("[jamful] worker misconfigured", JSON.stringify({ missing: name }));
    throw new ApiError("misconfigured");
  }
  return value;
}
