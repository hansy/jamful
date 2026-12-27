import { EMAIL_CODE_MAX_ATTEMPTS, type Me, type SessionResponse } from "@jamful/shared";
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { describe, expect, it, vi } from "vitest";
import worker from "../src/index";
import { api, claimUsername, env, freshEmail, newUser, outboxCode, uniqueName } from "./helpers";

function wrongCode(code: string): string {
  return code === "000000" ? "111111" : "000000";
}

const start = (email: unknown, ip?: string) => api("POST", "/v2/auth/email/start", { body: { email }, ip });
const verify = (email: string, code: string) => api<SessionResponse>("POST", "/v2/auth/email/verify", { body: { email, code } });

describe("email codes (dev outbox)", () => {
  it("sends a 6-digit code and stores only a hash", async () => {
    const email = freshEmail();
    expect((await start(`  ${email.toUpperCase()} `)).body).toEqual({ ok: true });
    const code = await outboxCode(email);
    expect(code).toMatch(/^\d{6}$/);
    const res = await verify(email, code);
    expect(res.status).toBe(200);
    expect(res.body.user.verified.email).toBe(true);

    const row = await env.JAMFUL_D1.prepare("SELECT email_hash FROM users WHERE id = ?")
      .bind(res.body.user.id)
      .first<{ email_hash: string }>();
    expect(row?.email_hash).toMatch(/^[0-9a-f]{64}$/);
    const dump = JSON.stringify(
      await env.JAMFUL_D1.prepare("SELECT * FROM users").all(),
    ) + JSON.stringify(await env.JAMFUL_D1.prepare("SELECT * FROM email_codes").all());
    expect(dump).not.toContain(email);

    // Single use.
    expect((await verify(email, code)).body.error).toBe("code_invalid");
  });

  it("rejects wrong codes, then locks after max attempts", async () => {
    const email = freshEmail();
    await start(email);
    const code = await outboxCode(email);
    for (let i = 0; i < EMAIL_CODE_MAX_ATTEMPTS; i += 1) {
      const res = await verify(email, wrongCode(code));
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("code_invalid");
    }
    expect((await verify(email, code)).body.error).toBe("code_expired");
  });

  it("expired codes return code_expired", async () => {
    const email = freshEmail();
    await start(email);
    const code = await outboxCode(email);
    await env.JAMFUL_D1.prepare("UPDATE email_codes SET expires_at = ?").bind(Date.now() - 1).run();
    expect((await verify(email, code)).body.error).toBe("code_expired");
  });

  it("a newer code replaces the older one", async () => {
    const email = freshEmail();
    await start(email);
    const first = await outboxCode(email);
    await start(email);
    const second = await outboxCode(email);
    if (first !== second) expect((await verify(email, first)).body.error).toBe("code_invalid");
    expect((await verify(email, second)).status).toBe(200);
  });

  it("rate limits sends per email", async () => {
    const email = freshEmail();
    let limited = false;
    for (let i = 0; i < 8 && !limited; i += 1) limited = (await start(email)).status === 429;
    expect(limited).toBe(true);
  });
});

describe("email sign-in and sign-up (dev outbox)", () => {
  it("signs back in to the account that owns the email", async () => {
    const email = freshEmail();
    const user = await newUser(email);
    const name = uniqueName("rec");
    expect((await claimUsername(user, name)).status).toBe(200);

    expect((await start(email.toUpperCase())).body).toEqual({ ok: true });
    const res = await verify(email, await outboxCode(email));
    expect(res.status).toBe(200);
    expect(res.body.token_type).toBe("Bearer");
    expect(res.body.user.id).toBe(user.id);
    expect(res.body.user.username).toBe(name);
    const me = await api<Me>("GET", "/v2/me", { token: res.body.access_token });
    expect(me.body.id).toBe(user.id);
  });

  it("rejects a wrong code without creating anything", async () => {
    const email = freshEmail();
    const count = async () => (await env.JAMFUL_D1.prepare("SELECT COUNT(*) AS n FROM users").first<{ n: number }>())!.n;
    const before = await count();
    await api("POST", "/v2/auth/email/start", { body: { email } });
    const code = wrongCode(await outboxCode(email));
    expect((await api("POST", "/v2/auth/email/verify", { body: { email, code } })).body.error).toBe("code_invalid");
    expect(await count()).toBe(before);
  });
});

describe("dev outbox guard", () => {
  it("is 404 on a non-local host even with the flag set", async () => {
    const res = await api("GET", "/v2/dev/outbox?email=a@example.com", { base: "https://api.jamful.social" });
    expect(res.status).toBe(404);
    expect(res.body.error).toBe("not_found");
  });

  it("is 404 when EMAIL_DEV_OUTBOX is unset, and email start then needs the EMAIL binding", async () => {
    const prodEnv = { ...env, EMAIL_DEV_OUTBOX: undefined } as unknown as Env;
    const ctx = createExecutionContext();
    const res = await worker.fetch(new Request("http://localhost/v2/dev/outbox?email=a@example.com"), prodEnv, ctx);
    await waitOnExecutionContext(ctx);
    expect(res.status).toBe(404);
  });

  it("production path sends through the EMAIL binding and writes no outbox row", async () => {
    const email = freshEmail();
    const send = vi.fn(async (_message: unknown) => ({ messageId: "test" }));
    const countOutbox = async () =>
      (await env.JAMFUL_D1.prepare("SELECT COUNT(*) AS n FROM dev_email_outbox").first<{ n: number }>())?.n ?? 0;
    const outboxBefore = await countOutbox();
    const prodEnv = { ...env, EMAIL_DEV_OUTBOX: undefined, EMAIL: { send } } as unknown as Env;
    const ctx = createExecutionContext();
    const res = await worker.fetch(
      new Request("https://api.jamful.social/v2/auth/email/start", {
        method: "POST",
        headers: { "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.9" },
        body: JSON.stringify({ email }),
      }),
      prodEnv,
      ctx,
    );
    await waitOnExecutionContext(ctx);
    expect(res.status).toBe(200);
    expect(send).toHaveBeenCalledTimes(1);
    const message = send.mock.calls[0]![0] as { to: string; from: { email: string }; subject: string; text: string };
    expect(message.to).toBe(email);
    expect(message.from.email).toBe("no-reply@jamful.social");
    const code = message.subject.match(/^(\d{6}) /)?.[1];
    expect(code).toBeTruthy();
    expect(message.text).toContain(code!);
    expect(await countOutbox()).toBe(outboxBefore);
    // The emailed code works.
    expect((await verify(email, code!)).status).toBe(200);
  });
});
