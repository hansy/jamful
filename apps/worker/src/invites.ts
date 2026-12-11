import {
  INVITE_TTL_MS,
  type AcceptInviteResponse,
  type InvitePreviewResponse,
  type InviteResponse,
} from "@jamful/shared";
import { blockedEitherWay, areFriends, makeFriends } from "./friends";
import { ApiError, optionalVar } from "./http";
import { getUserById, userPreview, type UserRow } from "./users";

const BASE62 = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz";
export const INVITE_CODE_LENGTH = 22;
const INVITE_CODE_PATTERN = /^[0-9A-Za-z]{16,64}$/;

/** 22 base62 characters (about 131 bits) from crypto randomness, without modulo bias. */
export function generateInviteCode(length = INVITE_CODE_LENGTH): string {
  let out = "";
  const buf = new Uint8Array(length * 2);
  while (out.length < length) {
    crypto.getRandomValues(buf);
    for (const byte of buf) {
      if (byte < 248) out += BASE62[byte % 62];
      if (out.length === length) break;
    }
  }
  return out;
}

function siteUrl(env: Env): string {
  return (optionalVar(env, "SITE_URL") ?? "https://jamful.social").replace(/\/+$/, "");
}

function toInviteResponse(env: Env, row: { code: string; expires_at: number }): InviteResponse {
  return { code: row.code, url: `${siteUrl(env)}/add/${row.code}`, expires_at: row.expires_at };
}

async function createInvite(env: Env, userId: string): Promise<InviteResponse> {
  const now = Date.now();
  const code = generateInviteCode();
  const expiresAt = now + INVITE_TTL_MS;
  await env.JAMFUL_D1.batch([
    // Drop long-dead invites for this user so the table doesn't grow forever.
    env.JAMFUL_D1.prepare(`DELETE FROM invites WHERE user_id = ? AND (revoked_at IS NOT NULL OR expires_at <= ?)`)
      .bind(userId, now),
    env.JAMFUL_D1.prepare(`INSERT INTO invites (code, user_id, created_at, expires_at, revoked_at) VALUES (?, ?, ?, ?, NULL)`)
      .bind(code, userId, now, expiresAt),
  ]);
  return toInviteResponse(env, { code, expires_at: expiresAt });
}

/** Returns the live invite link, creating one if none is live. */
export async function getOrCreateInvite(env: Env, user: UserRow): Promise<InviteResponse> {
  const live = await env.JAMFUL_D1.prepare(
    `SELECT code, expires_at FROM invites
    WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ?
    ORDER BY expires_at DESC LIMIT 1`,
  )
    .bind(user.id, Date.now())
    .first<{ code: string; expires_at: number }>();
  if (live) return toInviteResponse(env, live);
  return createInvite(env, user.id);
}

export async function resetInvite(env: Env, user: UserRow): Promise<InviteResponse> {
  await env.JAMFUL_D1.prepare(`UPDATE invites SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL`)
    .bind(Date.now(), user.id)
    .run();
  return createInvite(env, user.id);
}

async function liveInviteOwner(db: D1Database, code: string): Promise<UserRow | null> {
  if (!INVITE_CODE_PATTERN.test(code)) return null;
  const row = await db
    .prepare(`SELECT user_id FROM invites WHERE code = ? AND revoked_at IS NULL AND expires_at > ?`)
    .bind(code, Date.now())
    .first<{ user_id: string }>();
  if (!row) return null;
  return getUserById(db, row.user_id);
}

export async function previewInvite(db: D1Database, code: string): Promise<InvitePreviewResponse> {
  const inviter = await liveInviteOwner(db, code);
  if (!inviter) throw new ApiError("invite_not_found", "This invite link is invalid or has expired.");
  return { inviter: { username: inviter.username, avatar_url: inviter.avatar_url || null } };
}

export async function acceptInvite(db: D1Database, user: UserRow, code: string): Promise<AcceptInviteResponse> {
  const inviter = await liveInviteOwner(db, code);
  if (!inviter) throw new ApiError("invite_not_found", "This invite link is invalid or has expired.");
  if (inviter.id === user.id) throw new ApiError("cannot_add_self", "That's your own invite link.");
  if (await blockedEitherWay(db, user.id, inviter.id)) {
    throw new ApiError("invite_not_found", "This invite link is invalid or has expired.");
  }
  if (!(await areFriends(db, user.id, inviter.id))) {
    await makeFriends(db, user.id, inviter.id);
  }
  return { status: "accepted", friend: userPreview(inviter) };
}
