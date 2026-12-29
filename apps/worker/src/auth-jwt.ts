import { SignJWT, jwtVerify } from "jose";
import type { JWTPayload } from "./types";

export const ACCESS_TOKEN_TTL_SEC = 60 * 60 * 24 * 30;
/** The token is the only way into an anonymous account, so it outlasts a long time away. */
export const ANONYMOUS_TOKEN_TTL_SEC = 60 * 60 * 24 * 365 * 2;

export async function signAccessToken(
  payload: JWTPayload,
  secret: string,
  ttlSec = ACCESS_TOKEN_TTL_SEC,
): Promise<string> {
  const key = new TextEncoder().encode(secret);
  return new SignJWT(payload.anonymous ? { anonymous: true } : {})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(new Date(Date.now() + ttlSec * 1000))
    .sign(key);
}

/** Verifies an HS256 token. */
export async function verifyAccessToken(
  token: string,
  secret: string,
): Promise<JWTPayload | null> {
  try {
    const key = new TextEncoder().encode(secret);
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    const sub = typeof payload.sub === "string" && payload.sub ? payload.sub : null;
    return sub ? { sub, anonymous: payload.anonymous === true } : null;
  } catch {
    return null;
  }
}
