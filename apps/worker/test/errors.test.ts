import { createExecutionContext, waitOnExecutionContext } from "cloudflare:test";
import { expect, it } from "vitest";
import worker from "../src/index";
import { env } from "./helpers";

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
    new Request("http://localhost/v2/people/someone", {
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
