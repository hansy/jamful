import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";

export const REPO_ROOT = resolve(__dirname, "..", "..");
export const E2E_ROOT = resolve(__dirname, "..");
export const EXTENSION_DIR = join(REPO_ROOT, "apps", "extension");
export const WORKER_DIR = join(REPO_ROOT, "apps", "worker");
export const WEBSITE_DIR = join(REPO_ROOT, "apps", "website");
export const E2E_EXTENSION_BUILD = join(EXTENSION_DIR, ".output", "chrome-mv3-e2e");
export const PROD_EXTENSION_BUILD = join(EXTENSION_DIR, ".output", "chrome-mv3");

/** Scratch space for profiles, D1 state, logs. Override with E2E_TMP. Deleted per run. */
export const TMP_ROOT = process.env.E2E_TMP ?? join(tmpdir(), "jamful-e2e");
export const RUN_DIR = join(TMP_ROOT, "run");
export const PROFILES_DIR = join(TMP_ROOT, "profiles");
/** Screenshots worth keeping as evidence (small PNGs). */
export const ARTIFACTS_DIR = process.env.E2E_ARTIFACTS ?? join(E2E_ROOT, "artifacts");

export const PORTS = {
  /** The API origin the E2E extension is built against (logging/fault-injecting proxy). */
  api: Number(process.env.E2E_API_PORT ?? 8787),
  /** Real `wrangler dev` with the dev flags on (EMAIL_DEV_OUTBOX etc.). */
  worker: 8790,
  /** Second `wrangler dev` with every dev flag off (outbox 404, real rate limits, https-only URLs). */
  workerNoFlags: 8791,
  game: 4510,
  site: 3100,
  siteTls: 8443,
} as const;

export const API_BASE = `http://127.0.0.1:${PORTS.api}`;
export const WORKER_DIRECT = `http://127.0.0.1:${PORTS.worker}`;
export const WORKER_NOFLAGS = `http://127.0.0.1:${PORTS.workerNoFlags}`;
export const GAME_ORIGIN = `http://localhost:${PORTS.game}`;
export const GAME_ORIGIN_ALT = `http://127.0.0.1:${PORTS.game}`;
export const SITE_ORIGIN = "https://jamful.localhost";

/** Chrome derives an unpacked extension's id from its absolute path. */
export function unpackedExtensionId(path: string): string {
  const hex = createHash("sha256").update(path).digest("hex").slice(0, 32);
  return [...hex].map((c) => String.fromCharCode(97 + parseInt(c, 16))).join("");
}

export const EXTENSION_ID = unpackedExtensionId(E2E_EXTENSION_BUILD);

export function ensureDirs(): void {
  for (const d of [TMP_ROOT, RUN_DIR, PROFILES_DIR, ARTIFACTS_DIR]) mkdirSync(d, { recursive: true });
}
