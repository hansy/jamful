import { SignJWT, jwtVerify } from "jose";
import type { JWTPayload } from "./types";

export const ACCESS_TOKEN_TTL_SEC = 60 * 60 * 24 * 30;

export async function signAccessToken(
  payload: JWTPayload,
  secret: string,
  ttlSec = ACCESS_TOKEN_TTL_SEC,
): Promise<string> {
  const key = new TextEncoder().encode(secret);
  const claims: Record<string, string> = {};
  // Legacy v1 claims, only set for the v1 X sign-in response.
  if (payload.xid) claims.xid = payload.xid;
  if (payload.name) claims.name = payload.name;
  if (payload.av) claims.av = payload.av;
  return new SignJWT(claims)
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(payload.sub)
    .setIssuedAt()
    .setExpirationTime(new Date(Date.now() + ttlSec * 1000))
    .sign(key);
}

/** Verifies an HS256 token. `xid` is optional (v1 tokens carry it, v2 tokens may not). */
export async function verifyAccessToken(
  token: string,
  secret: string,
): Promise<JWTPayload | null> {
  try {
    const key = new TextEncoder().encode(secret);
    const { payload } = await jwtVerify(token, key, { algorithms: ["HS256"] });
    const sub = typeof payload.sub === "string" && payload.sub ? payload.sub : null;
    if (!sub) return null;
    return {
      sub,
      xid: typeof payload.xid === "string" ? payload.xid : undefined,
      name: typeof payload.name === "string" ? payload.name : undefined,
      av: typeof payload.av === "string" ? payload.av : undefined,
    };
  } catch {
    return null;
  }
}
