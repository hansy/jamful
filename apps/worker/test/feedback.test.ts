import { FEEDBACK_MAX_LENGTH, MAX_FEEDBACK_PER_HOUR } from "@jamful/shared";
import { describe, expect, it } from "vitest";
import { api, env, newUser, verifyEmail, type TestUser } from "./helpers";

/** Feedback is only accepted from an account with a verified email (or X). */
async function verifiedUser(): Promise<TestUser> {
  const user = await newUser();
  await verifyEmail(user);
  return user;
}

type FeedbackRow = { id: string; user_id: string | null; game_url: string; registry_game_id: string | null; text: string; created_at: number };

async function rowsFor(user: TestUser): Promise<FeedbackRow[]> {
  return (await env.JAMFUL_D1.prepare("SELECT * FROM feedback WHERE user_id = ? ORDER BY created_at").bind(user.id).all<FeedbackRow>()).results;
}

async function send(user: TestUser, body: unknown, base?: string) {
  return api("POST", "/v2/feedback", { token: user.token, body, base });
}

describe("POST /v2/feedback", () => {
  it("requires auth", async () => {
    const res = await api("POST", "/v2/feedback", { body: { url: "https://example.com", text: "hi" } });
    expect(res.status).toBe(401);
    expect(res.body.error).toBe("unauthorized");
  });

  it("refuses an account with no verified email or X, and stores nothing", async () => {
    const user = await newUser();
    const res = await send(user, { url: "https://example.com", text: "hi" });
    expect(res.status).toBe(403);
    expect(res.body.error).toBe("verification_required");
    expect(await rowsFor(user)).toHaveLength(0);
  });

  it("stores a normalized note and returns only { ok: true }", async () => {
    const user = await verifiedUser();
    const before = Date.now();
    const res = await send(user, { url: "https://Example.com/Games/Snake/?ref=x#top", text: "  Love the jump physics!  " });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });
    const rows = await rowsFor(user);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      user_id: user.id,
      game_url: "https://example.com/Games/Snake",
      registry_game_id: null,
      text: "Love the jump physics!",
    });
    expect(rows[0]!.created_at).toBeGreaterThanOrEqual(before);
  });

  it("records the registry game id when the URL matches the bundled registry", async () => {
    const user = await verifiedUser();
    expect((await send(user, { url: "https://beatbackgame.com/level/3", text: "Level 3 is too hard" })).status).toBe(200);
    const [row] = await rowsFor(user);
    expect(row!.game_url).toBe("https://beatbackgame.com/level/3");
    expect(row!.registry_game_id).toBe("beatbackgame.com");
  });

  it("keeps line breaks and strips other control characters", async () => {
    const user = await verifiedUser();
    const res = await send(user, { url: "https://example.com/g", text: "line one\r\nline\u0000 two\u0007\rline\tthree\n\n" });
    expect(res.status).toBe(200);
    const [row] = await rowsFor(user);
    expect(row!.text).toBe("line one\nline two\nlinethree");
  });

  it("enforces 1..FEEDBACK_MAX_LENGTH characters after trimming", async () => {
    const user = await verifiedUser();
    for (const text of ["", "   ", "\n\n", "\u0000\u0007", 42, null]) {
      const res = await send(user, { url: "https://example.com/g", text });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("invalid_request");
    }
    const tooLong = await send(user, { url: "https://example.com/g", text: "a".repeat(FEEDBACK_MAX_LENGTH + 1) });
    expect(tooLong.status).toBe(400);
    expect(tooLong.body.error).toBe("invalid_request");
    expect(await rowsFor(user)).toEqual([]);

    const max = await send(user, { url: "https://example.com/g", text: `  ${"a".repeat(FEEDBACK_MAX_LENGTH)}  ` });
    expect(max.status).toBe(200);
    // Characters, not UTF-16 units: 2000 emoji fit.
    const emoji = await send(user, { url: "https://example.com/g", text: "🎮".repeat(FEEDBACK_MAX_LENGTH) });
    expect(emoji.status).toBe(200);
    const rows = await rowsFor(user);
    expect(rows.map((r) => Array.from(r.text).length)).toEqual([FEEDBACK_MAX_LENGTH, FEEDBACK_MAX_LENGTH]);
  });

  it("validates url like presence", async () => {
    const user = await verifiedUser();
    for (const url of [undefined, "", "not a url", "http://example.com/g", "ftp://example.com", "javascript:alert(1)", `https://example.com/${"a".repeat(600)}`]) {
      const res = await send(user, { url, text: "hello" });
      expect(res.status).toBe(400);
      expect(res.body.error).toBe("invalid_request");
    }
    expect(await rowsFor(user)).toEqual([]);

    // http://localhost only under the dev flag on a local host.
    expect((await send(user, { url: "http://localhost:5173/game?x=1", text: "dev" })).status).toBe(200);
    const prod = await send(user, { url: "http://localhost:5173/game", text: "dev" }, "https://api.jamful.social");
    expect(prod.status).toBe(400);
    const rows = await rowsFor(user);
    expect(rows.map((r) => r.game_url)).toEqual(["http://localhost:5173/game"]);
  });

  it("requires a JSON body", async () => {
    const user = await verifiedUser();
    const res = await api("POST", "/v2/feedback", {
      token: user.token,
      headers: { "Content-Type": "text/plain" },
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("invalid_request");
  });

  it("rate limits per user at MAX_FEEDBACK_PER_HOUR", async () => {
    const user = await verifiedUser();
    for (let i = 0; i < MAX_FEEDBACK_PER_HOUR; i += 1) {
      expect((await send(user, { url: "https://example.com/g", text: `note ${i}` })).status).toBe(200);
    }
    const limited = await send(user, { url: "https://example.com/g", text: "one more" });
    expect(limited.status).toBe(429);
    expect(limited.body.error).toBe("rate_limited");
    expect(await rowsFor(user)).toHaveLength(MAX_FEEDBACK_PER_HOUR);
    // Another user is unaffected.
    const other = await verifiedUser();
    expect((await send(other, { url: "https://example.com/g", text: "hi" })).status).toBe(200);
  });
});
