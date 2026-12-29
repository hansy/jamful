import {
  MAX_FOLLOWS_PER_HOUR,
  MAX_FRIEND_CODES_PER_HOUR,
  MAX_USAGE_REPORTS_PER_HOUR,
} from "@jamful/shared";
import { ApiError, clientIp, devFlag, optionalVar } from "./http";
import { logWorkerError } from "./public-errors";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/** As long as the longest window. With one cleanup a day, a row is gone within two. */
export const RATE_LIMITS_KEPT_MS = DAY;

export type RateLimitRule = { limit: number; windowMs: number };

/** Fixed-window limits, counted in the D1 `rate_limits` table. */
export const RATE_LIMITS = {
  usernameCheckPerUser: { limit: 120, windowMs: HOUR },
  usernameChangePerUser: { limit: 10, windowMs: HOUR },
  /** Keep anyone from guessing codes. Accounts are free to make, so the first alone would not. */
  friendCodesPerUser: { limit: MAX_FRIEND_CODES_PER_HOUR, windowMs: HOUR },
  friendCodesPerIp: { limit: 60, windowMs: HOUR },
  emailSendPerEmail: { limit: 5, windowMs: HOUR },
  emailSendPerIp: { limit: 60, windowMs: HOUR },
  /** All of Jamful together, far above normal use. Many computers at once could otherwise send any number. */
  emailSendTotal: { limit: 500, windowMs: HOUR },
  emailVerifyPerIp: { limit: 60, windowMs: HOUR },
  /** Over all the codes sent to one address, so guessing goes nowhere from any number of places. */
  emailVerifyPerEmail: { limit: 20, windowMs: DAY },
  /** A school or a phone network can be behind one address. */
  anonymousPerIp: { limit: 60, windowMs: HOUR },
  oauthPerIp: { limit: 60, windowMs: HOUR },
  followsPerUser: { limit: MAX_FOLLOWS_PER_HOUR, windowMs: HOUR },
  savedWritesPerUser: { limit: 600, windowMs: HOUR },
  avatarPerUser: { limit: 120, windowMs: HOUR },
  usagePerIp: { limit: MAX_USAGE_REPORTS_PER_HOUR, windowMs: HOUR },
} satisfies Record<string, RateLimitRule>;

export type RateLimitName = keyof typeof RATE_LIMITS;

/**
 * Subjects (IP addresses, user ids, email addresses) are stored only as a keyed
 * HMAC, so the table never holds a raw IP or address. `cleanup.ts` removes rows within two days.
 */
async function subjectKey(env: Env, subject: string): Promise<string> {
  const secret = optionalVar(env, "JWT_SECRET") ?? "jamful-rate-limit";
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(`rate-limit:${secret}`),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const mac = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(subject));
  return [...new Uint8Array(mac).slice(0, 16)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/**
 * Counts one hit for `name:subject` and throws `rate_limited` past the limit.
 * With DEV_RELAX_RATE_LIMITS=1 on a local host, limits are 100x higher.
 */
export async function enforceRateLimit(
  env: Env,
  request: Request,
  name: RateLimitName,
  subject: string,
): Promise<void> {
  const rule = RATE_LIMITS[name];
  const limit = devFlag(env, request, "DEV_RELAX_RATE_LIMITS") ? rule.limit * 100 : rule.limit;
  const now = Date.now();
  const windowStart = Math.floor(now / rule.windowMs) * rule.windowMs;
  const row = await env.JAMFUL_D1.prepare(
    `INSERT INTO rate_limits (key, window_start, count) VALUES (?, ?, 1)
    ON CONFLICT(key) DO UPDATE SET
      count = CASE WHEN rate_limits.window_start = excluded.window_start THEN rate_limits.count + 1 ELSE 1 END,
      window_start = excluded.window_start
    RETURNING count`,
  )
    .bind(`${name}:${await subjectKey(env, subject)}`, windowStart)
    .first<{ count: number }>();

  if ((row?.count ?? 0) > limit) {
    const retryAfterSec = Math.max(1, Math.ceil((windowStart + rule.windowMs - now) / 1000));
    throw new ApiError("rate_limited", undefined, { "Retry-After": String(retryAfterSec) });
  }
}

/**
 * Per-IP limit held in memory at the edge, so it costs no D1 writes. It is only
 * a brake on abuse: without the binding, requests are served.
 */
export async function limitIp(env: Env, request: Request, limiter: RateLimit | undefined = env.IP_LIMIT): Promise<void> {
  if (!limiter || devFlag(env, request, "DEV_RELAX_RATE_LIMITS")) return;
  let allowed = true;
  try {
    allowed = (await limiter.limit({ key: clientIp(request) })).success;
  } catch (error) {
    logWorkerError("rate limiter unavailable", error);
  }
  if (!allowed) throw new ApiError("rate_limited", undefined, { "Retry-After": "60" });
}
