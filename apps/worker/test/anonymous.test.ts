import { GENERATED_USERNAME_PATTERN, type SessionResponse } from "@jamful/shared";
import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import worker from "../src/index";
import { api, env } from "./helpers";

describe("anonymous sign-up robustness", () => {
  it("handles many concurrent sign-ups", async () => {
    const results = await Promise.all(
      Array.from({ length: 60 }, () => api<SessionResponse>("POST", "/v2/auth/anonymous")),
    );
    expect(results.map((r) => r.status)).toEqual(Array(60).fill(200));
    const ids = new Set(results.map((r) => r.body.user.id));
    const names = new Set(results.map((r) => r.body.user.username));
    expect(ids.size).toBe(60);
    expect(names.size).toBe(60);
    for (const name of names) expect(name).toMatch(GENERATED_USERNAME_PATTERN);
  });

  it("unexpected failures return internal_error JSON with CORS and no internals", async () => {
    const leak = "D1_ERROR: internal error; reference = sh9i5e0jfniqt1c81nq20i22 (SQLITE_FULL: database or disk is full)";
    const brokenDb = {
      prepare() {
        throw new Error(leak);
      },
      batch() {
        throw new Error(leak);
      },
    };
    const brokenEnv = { ...env, JAMFUL_D1: brokenDb } as unknown as Env;
    const ctx = createExecutionContext();
    const res = await worker.fetch(
      new Request("http://localhost/v2/auth/anonymous", {
        method: "POST",
        headers: { Origin: "https://jamful.localhost", "CF-Connecting-IP": "198.51.100.1" },
      }),
      brokenEnv,
      ctx,
    );
    await waitOnExecutionContext(ctx);
    expect(res.status).toBe(500);
    expect(res.headers.get("Content-Type")).toBe("application/json");
    expect(res.headers.get("Access-Control-Allow-Origin")).toBe("https://jamful.localhost");
    const text = await res.text();
    expect(JSON.parse(text)).toEqual({ error: "internal_error", message: "Something went wrong. Try again." });
    for (const secret of ["reference", "D1_ERROR", "SQLITE", "disk"]) expect(text).not.toContain(secret);
  });
});
