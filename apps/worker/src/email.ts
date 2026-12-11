import { EMAIL_CODE_MAX_ATTEMPTS, EMAIL_CODE_TTL_MS } from "@jamful/shared";
import { ApiError, devFlag, optionalVar, requireVar } from "./http";
import { logWorkerError } from "./public-errors";

export type EmailCodePurpose = "verify" | "recover";

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Trim + lowercase. Throws `email_invalid` for anything that is not an address. */
export function normalizeEmail(input: unknown): string {
  if (typeof input !== "string") throw new ApiError("email_invalid", "Enter a valid email address.");
  const email = input.trim().toLowerCase();
  if (email.length > 254 || !EMAIL_PATTERN.test(email)) {
    throw new ApiError("email_invalid", "Enter a valid email address.");
  }
  return email;
}

function toHex(buffer: ArrayBuffer): string {
  return [...new Uint8Array(buffer)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function hmacHex(key: string, message: string): Promise<string> {
  const cryptoKey = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(key),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return toHex(await crypto.subtle.sign("HMAC", cryptoKey, new TextEncoder().encode(message)));
}

/** `HMAC-SHA256(EMAIL_HASH_KEY, normalized_email)`. The address itself is never stored. */
export async function hashEmail(env: Env, normalizedEmail: string): Promise<string> {
  return hmacHex(requireVar(env, "EMAIL_HASH_KEY"), normalizedEmail);
}

async function hashCode(
  env: Env,
  purpose: EmailCodePurpose,
  emailHash: string,
  code: string,
): Promise<string> {
  return hmacHex(requireVar(env, "EMAIL_HASH_KEY"), `code:${purpose}:${emailHash}:${code}`);
}

function generateCode(): string {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x1_0000_0000 / 1_000_000) * 1_000_000;
  for (;;) {
    crypto.getRandomValues(buf);
    if (buf[0]! < limit) return String(buf[0]! % 1_000_000).padStart(6, "0");
  }
}

function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Creates a fresh single-use code (replacing earlier ones for the same
 * purpose, email and user) and delivers it.
 */
export async function issueEmailCode(
  env: Env,
  request: Request,
  input: { purpose: EmailCodePurpose; email: string; emailHash: string; userId: string },
): Promise<void> {
  const outbox = devFlag(env, request, "EMAIL_DEV_OUTBOX");
  if (!outbox && !env.EMAIL) {
    throw new ApiError("misconfigured");
  }
  const code = generateCode();
  const now = Date.now();
  const codeHash = await hashCode(env, input.purpose, input.emailHash, code);
  const db = env.JAMFUL_D1;
  const statements = [
    db.prepare(`DELETE FROM email_codes WHERE purpose = ? AND email_hash = ? AND user_id = ?`)
      .bind(input.purpose, input.emailHash, input.userId),
    db.prepare(`DELETE FROM email_codes WHERE expires_at < ?`).bind(now - EMAIL_CODE_TTL_MS),
    db.prepare(
      `INSERT INTO email_codes (id, purpose, email_hash, user_id, code_hash, attempts, created_at, expires_at)
      VALUES (?, ?, ?, ?, ?, 0, ?, ?)`,
    ).bind(crypto.randomUUID(), input.purpose, input.emailHash, input.userId, codeHash, now, now + EMAIL_CODE_TTL_MS),
  ];
  if (outbox) {
    statements.push(
      db.prepare(
        `INSERT INTO dev_email_outbox (email_hash, purpose, code, created_at) VALUES (?, ?, ?, ?)
        ON CONFLICT(email_hash) DO UPDATE SET purpose = excluded.purpose, code = excluded.code, created_at = excluded.created_at`,
      ).bind(input.emailHash, input.purpose, code, now),
    );
  }
  await db.batch(statements);
  if (outbox) return;
  await sendCodeEmail(env, input.email, input.purpose, code);
}

async function sendCodeEmail(
  env: Env,
  to: string,
  purpose: EmailCodePurpose,
  code: string,
): Promise<void> {
  const fromAddress = optionalVar(env, "EMAIL_FROM_ADDRESS") ?? "no-reply@jamful.social";
  const minutes = Math.round(EMAIL_CODE_TTL_MS / 60000);
  const action = purpose === "verify" ? "verify your email" : "sign in to your account";
  const subject = `${code} is your Jamful code`;
  const text = [
    `Your Jamful code is ${code}.`,
    "",
    `Enter it in the Jamful extension to ${action}. It expires in ${minutes} minutes.`,
    "",
    "If you didn't ask for this, you can ignore this email.",
  ].join("\n");
  const html = `<p>Your Jamful code is</p>
<p style="font-size:28px;font-weight:700;letter-spacing:6px;font-family:monospace">${code}</p>
<p>Enter it in the Jamful extension to ${action}. It expires in ${minutes} minutes.</p>
<p style="color:#666">If you didn't ask for this, you can ignore this email.</p>`;
  try {
    await env.EMAIL.send({
      to,
      from: { email: fromAddress, name: "Jamful" },
      subject,
      text,
      html,
    });
  } catch (error) {
    logWorkerError("email send failed", error, {
      purpose,
      code: (error as { code?: string } | null)?.code ?? null,
    });
    throw new ApiError("misconfigured", "Jamful couldn't send the email right now. Try again later.");
  }
}

/**
 * Checks a code. On success the code is consumed and its user id returned.
 * Throws `code_invalid` / `code_expired` otherwise.
 */
export async function consumeEmailCode(
  env: Env,
  input: { purpose: EmailCodePurpose; emailHash: string; userId?: string; code: unknown },
): Promise<string> {
  const code = typeof input.code === "string" ? input.code.trim() : "";
  const db = env.JAMFUL_D1;
  const row = await db
    .prepare(
      `SELECT id, user_id, code_hash, attempts, expires_at FROM email_codes
      WHERE purpose = ? AND email_hash = ? ${input.userId ? "AND user_id = ?" : ""}
      ORDER BY created_at DESC LIMIT 1`,
    )
    .bind(...(input.userId ? [input.purpose, input.emailHash, input.userId] : [input.purpose, input.emailHash]))
    .first<{ id: string; user_id: string; code_hash: string; attempts: number; expires_at: number }>();
  if (!row) throw new ApiError("code_invalid", "That code isn't right. Request a new one.");
  if (row.expires_at <= Date.now()) {
    await db.prepare(`DELETE FROM email_codes WHERE id = ?`).bind(row.id).run();
    throw new ApiError("code_expired", "That code expired. Request a new one.");
  }
  if (row.attempts >= EMAIL_CODE_MAX_ATTEMPTS) {
    await db.prepare(`DELETE FROM email_codes WHERE id = ?`).bind(row.id).run();
    throw new ApiError("code_expired", "Too many attempts. Request a new code.");
  }
  if (!/^\d{6}$/.test(code)) {
    await db.prepare(`UPDATE email_codes SET attempts = attempts + 1 WHERE id = ?`).bind(row.id).run();
    throw new ApiError("code_invalid", "That code isn't right.");
  }
  const candidate = await hashCode(env, input.purpose, input.emailHash, code);
  if (!timingSafeEqualHex(candidate, row.code_hash)) {
    await db.prepare(`UPDATE email_codes SET attempts = attempts + 1 WHERE id = ?`).bind(row.id).run();
    throw new ApiError("code_invalid", "That code isn't right.");
  }
  // Single use: delete it. `changes` guards against two concurrent verifications.
  const deleted = await db.prepare(`DELETE FROM email_codes WHERE id = ?`).bind(row.id).run();
  if (!deleted.meta.changes) throw new ApiError("code_invalid", "That code was already used.");
  await db.prepare(`DELETE FROM dev_email_outbox WHERE email_hash = ?`).bind(input.emailHash).run();
  return row.user_id;
}
