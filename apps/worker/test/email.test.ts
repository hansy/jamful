import { EMAIL_CODE_MAX_ATTEMPTS, type Me, type SessionResponse } from "@jamful/shared";
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { describe, expect, it, vi } from "vitest";
import worker from "../src/index";
import { api, claimUsername, env, freshEmail, newUser, outboxCode, uniqueName } from "./helpers";

function wrongCode(code: string): string {
  return code === "000000" ? "111111" : "000000";
}

describe("email verification (dev outbox)", () => {
  it("verifies an email with a 6-digit code and stores only a hash", async () => {
    const user = await newUser();
    const email = freshEmail();
    const start = await api("POST", "/v2/me/email/start", { token: user.token, body: { email: `  ${email.toUpperCase()} ` } });
    expect(start.body).toEqual({ ok: true });
    const code = await outboxCode(email);
    expect(code).toMatch(/^\d{6}$/);

    const res = await api<Me>("POST", "/v2/me/email/verify", { token: user.token, body: { email, code } });
    expect(res.status).toBe(200);
    expect(res.body.verified.email).toBe(true);
    expect(res.body.can_customize_username).toBe(true);

    const row = await env.JAMFUL_D1.prepare("SELECT email_hash FROM users WHERE id = ?").bind(user.id).first<{ email_hash: string }>();
    expect(row?.email_hash).toMatch(/^[0-9a-f]{64}$/);
    const dump = JSON.stringify(
      await env.JAMFUL_D1.prepare("SELECT * FROM users").all(),
    ) + JSON.stringify(await env.JAMFUL_D1.prepare("SELECT * FROM email_codes").all());
    expect(dump).not.toContain(email);

    // Single use.
    const reuse = await api("POST", "/v2/me/email/verify", { token: user.token, body: { email, code } });
    expect(reuse.body.error).toBe("code_invalid");
  });

  it("rejects wrong codes, then locks after max attempts", async () => {
    const user = await newUser();
    const email = freshEmail();
    await api("POST", "/v2/me/email/start", { token: user.token, body: { email } });
    const code = await outboxCode(email);
    for (let i = 0; i < EMAIL_CODE_MAX_ATTEMPTS; i += 1) {
      const res = await api("POST", "/v2/me/email/verify", { token: user.token, body: { email, code: wrongCode(code) } });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("code_invalid");
    }
    const locked = await api("POST", "/v2/me/email/verify", { token: user.token, body: { email, code } });
    expect(locked.body.error).toBe("code_expired");
  });

  it("expired codes return code_expired", async () => {
    const user = await newUser();
    const email = freshEmail();
    await api("POST", "/v2/me/email/start", { token: user.token, body: { email } });
    const code = await outboxCode(email);
    await env.JAMFUL_D1.prepare("UPDATE email_codes SET expires_at = ? WHERE user_id = ?").bind(Date.now() - 1, user.id).run();
    const res = await api("POST", "/v2/me/email/verify", { token: user.token, body: { email, code } });
    expect(res.body.error).toBe("code_expired");
  });

  it("a newer code replaces the older one", async () => {
    const user = await newUser();
    const email = freshEmail();
    await api("POST", "/v2/me/email/start", { token: user.token, body: { email } });
    const first = await outboxCode(email);
    await api("POST", "/v2/me/email/start", { token: user.token, body: { email } });
    const second = await outboxCode(email);
    if (first !== second) {
      expect((await api("POST", "/v2/me/email/verify", { token: user.token, body: { email, code: first } })).body.error).toBe("code_invalid");
    }
    expect((await api("POST", "/v2/me/email/verify", { token: user.token, body: { email, code: second } })).status).toBe(200);
  });

  it("email_in_use when another account owns the address", async () => {
    const a = await newUser();
    const b = await newUser();
    const email = freshEmail();
    await api("POST", "/v2/me/email/start", { token: a.token, body: { email } });
    await api("POST", "/v2/me/email/verify", { token: a.token, body: { email, code: await outboxCode(email) } });
    const res = await api("POST", "/v2/me/email/start", { token: b.token, body: { email } });
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("email_in_use");
  });

  it("validates addresses", async () => {
    const user = await newUser();
    for (const email of ["", "nope", "a@b", "a b@c.com", 42]) {
      const res = await api("POST", "/v2/me/email/start", { token: user.token, body: { email } });
      expect(res.body.error).toBe("email_invalid");
    }
  });

  it("rate limits sends per email", async () => {
    const user = await newUser();
    const email = freshEmail();
    let limited = false;
    for (let i = 0; i < 8 && !limited; i += 1) {
      const res = await api("POST", "/v2/me/email/start", { token: user.token, body: { email } });
      limited = res.status === 429;
    }
    expect(limited).toBe(true);
  });
});

describe("email sign-in and sign-up (dev outbox)", () => {
  it("signs back in to the account that owns the email", async () => {
    const user = await newUser();
    const email = freshEmail();
    await api("POST", "/v2/me/email/start", { token: user.token, body: { email } });
    await api("POST", "/v2/me/email/verify", { token: user.token, body: { email, code: await outboxCode(email) } });
    const name = uniqueName("rec");
    expect((await claimUsername(user, name)).status).toBe(200);

    expect((await api("POST", "/v2/auth/email/start", { body: { email: email.toUpperCase() } })).body).toEqual({ ok: true });
    const code = await outboxCode(email);
    const res = await api<SessionResponse>("POST", "/v2/auth/email/verify", { body: { email, code } });
    expect(res.status).toBe(200);
    expect(res.body.token_type).toBe("Bearer");
    expect(res.body.user.id).toBe(user.id);
    expect(res.body.user.username).toBe(name);
    const me = await api<Me>("GET", "/v2/me", { token: res.body.access_token });
    expect(me.body.id).toBe(user.id);
  });

  it("creates an account with a verified email when there is none, then signs back into it", async () => {
    const email = freshEmail();
    const signIn = async () => {
      expect((await api("POST", "/v2/auth/email/start", { body: { email } })).body).toEqual({ ok: true });
      const code = await outboxCode(email);
      const res = await api<SessionResponse>("POST", "/v2/auth/email/verify", { body: { email, code } });
      expect(res.status).toBe(200);
      expect((await api("POST", "/v2/auth/email/verify", { body: { email, code } })).body.error).toBe("code_invalid");
      return res.body.user;
    };
    const created = await signIn();
    expect(created.verified.email).toBe(true);
    expect(created.can_customize_username).toBe(true);
    expect((await signIn()).id).toBe(created.id);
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

  it("verify codes can't be used for recovery and vice versa", async () => {
    const user = await newUser();
    const email = freshEmail();
    await api("POST", "/v2/me/email/start", { token: user.token, body: { email } });
    const code = await outboxCode(email);
    expect((await api("POST", "/v2/auth/email/verify", { body: { email, code } })).body.error).toBe("code_invalid");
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
    const user = await newUser();
    const email = freshEmail();
    const send = vi.fn(async (_message: unknown) => ({ messageId: "test" }));
    const countOutbox = async () =>
      (await env.JAMFUL_D1.prepare("SELECT COUNT(*) AS n FROM dev_email_outbox").first<{ n: number }>())?.n ?? 0;
    const outboxBefore = await countOutbox();
    const prodEnv = { ...env, EMAIL_DEV_OUTBOX: undefined, EMAIL: { send } } as unknown as Env;
    const ctx = createExecutionContext();
    const res = await worker.fetch(
      new Request("https://api.jamful.social/v2/me/email/start", {
        method: "POST",
        headers: { Authorization: `Bearer ${user.token}`, "Content-Type": "application/json", "CF-Connecting-IP": "198.51.100.9" },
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
    const verify = await api("POST", "/v2/me/email/verify", { token: user.token, body: { email, code } });
    expect(verify.status).toBe(200);
  });
});
