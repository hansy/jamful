/**
 * Starts everything the suite needs and stops it in the returned teardown:
 *   - builds the E2E extension against the API proxy (skip with E2E_SKIP_BUILD=1)
 *   - two `wrangler dev` workers on throwaway D1 state (dev flags on / off)
 *   - the aux process (API proxy, game site, TLS front for https://jamful.localhost)
 *   - the website (`vite dev`) with VITE_API_BASE_URL / VITE_EXTENSION_ID set for this run
 * Secrets for the workers are generated per run; apps/worker/.env.local is never read.
 */
import { execSync, spawn, type ChildProcess } from "node:child_process";
import { randomBytes } from "node:crypto";
import { existsSync, openSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import type { FullConfig } from "@playwright/test";
import {
  API_BASE,
  E2E_EXTENSION_BUILD,
  E2E_ROOT,
  EXTENSION_DIR,
  EXTENSION_ID,
  PORTS,
  PROFILES_DIR,
  RUN_DIR,
  TMP_ROOT,
  WEBSITE_DIR,
  WORKER_DIR,
  ensureDirs,
} from "./harness/config";

const children: ChildProcess[] = [];

function log(msg: string) {
  console.log(`[e2e setup] ${msg}`);
}

function start(name: string, cmd: string, args: string[], opts: { cwd: string; env?: Record<string, string> }) {
  const out = openSync(join(RUN_DIR, `${name}.log`), "a");
  const child = spawn(cmd, args, {
    cwd: opts.cwd,
    env: { ...process.env, ...opts.env },
    stdio: ["ignore", out, out],
    detached: true,
  });
  children.push(child);
  return child;
}

async function waitFor(url: string, name: string, timeoutMs = 120_000, insecure = false) {
  const deadline = Date.now() + timeoutMs;
  let last = "";
  while (Date.now() < deadline) {
    try {
      if (insecure) {
        execSync(`curl -sk -o /dev/null -w "%{http_code}" ${url} | grep -q 200`, { stdio: "ignore" });
        return;
      }
      const res = await fetch(url);
      if (res.ok) return;
      last = `HTTP ${res.status}`;
    } catch (e) {
      last = String(e);
    }
    await new Promise((r) => setTimeout(r, 500));
  }
  throw new Error(`${name} did not come up at ${url} (${last}); see ${RUN_DIR}/${name}.log`);
}

async function portFree(port: number): Promise<boolean> {
  try {
    await fetch(`http://127.0.0.1:${port}/`, { signal: AbortSignal.timeout(1000) });
    return false;
  } catch {
    return true;
  }
}

function workerEnv(flags: boolean): string {
  const lines = [
    `JWT_SECRET=e2e-${randomBytes(24).toString("hex")}`,
    `EMAIL_HASH_KEY=e2e-${randomBytes(24).toString("hex")}`,
    `SITE_URL=https://jamful.localhost`,
  ];
  if (flags) lines.push("EMAIL_DEV_OUTBOX=1", "ALLOW_INSECURE_GAME_URLS=1", "DEV_RELAX_RATE_LIMITS=1");
  return lines.join("\n") + "\n";
}

export default async function globalSetup(_config: FullConfig) {
  ensureDirs();
  rmSync(RUN_DIR, { recursive: true, force: true });
  rmSync(PROFILES_DIR, { recursive: true, force: true });
  ensureDirs();

  const df = execSync("df -k /System/Volumes/Data | tail -1").toString().trim().split(/\s+/);
  const freeGb = Number(df[3]) / 1024 / 1024;
  log(`free disk: ${freeGb.toFixed(1)} GB`);
  if (freeGb < 1.5) throw new Error("Less than 1.5 GB free; refusing to start browsers (ENOSPC risk).");

  for (const p of Object.values(PORTS)) {
    if (!(await portFree(p))) throw new Error(`Port ${p} is in use. Stop whatever is running there first.`);
  }

  if (process.env.E2E_SKIP_BUILD !== "1" || !existsSync(join(E2E_EXTENSION_BUILD, "manifest.json"))) {
    log(`building E2E extension against ${API_BASE}`);
    execSync("bun run build:e2e", {
      cwd: EXTENSION_DIR,
      env: { ...process.env, WXT_API_BASE_URL: API_BASE },
      stdio: ["ignore", openSync(join(RUN_DIR, "build-e2e.log"), "a"), openSync(join(RUN_DIR, "build-e2e.log"), "a")],
    });
  }
  log(`extension id ${EXTENSION_ID}`);

  // Workers on throwaway D1 state with per-run secrets.
  for (const [name, flags, port] of [
    ["worker", true, PORTS.worker],
    ["worker-noflags", false, PORTS.workerNoFlags],
  ] as const) {
    const envFile = join(RUN_DIR, `${name}.env`);
    const state = join(RUN_DIR, `${name}-state`);
    writeFileSync(envFile, workerEnv(flags), { mode: 0o600 });
    execSync(`npx wrangler d1 migrations apply JAMFUL_D1 --local --persist-to "${state}"`, {
      cwd: WORKER_DIR,
      stdio: ["ignore", openSync(join(RUN_DIR, `${name}.log`), "a"), openSync(join(RUN_DIR, `${name}.log`), "a")],
      env: { ...process.env, CI: "1" },
    });
    start(
      name,
      "npx",
      [
        "wrangler", "dev", "--ip", "127.0.0.1", "--port", String(port), "--persist-to", state,
        "--env-file", envFile, "--show-interactive-dev-session=false",
        "--inspector-port", String(port + 1000),
      ],
      { cwd: WORKER_DIR, env: { CI: "1" } },
    );
  }

  // TLS cert for https://jamful.localhost (Chromium runs with ignoreHTTPSErrors).
  const cert = join(RUN_DIR, "site.crt");
  const key = join(RUN_DIR, "site.key");
  execSync(
    `openssl req -x509 -newkey rsa:2048 -nodes -keyout "${key}" -out "${cert}" -days 2 -subj "/CN=jamful.localhost" -addext "subjectAltName=DNS:jamful.localhost"`,
    { stdio: "ignore" },
  );

  start("aux", "bun", [join(E2E_ROOT, "harness", "aux-server.ts")], {
    cwd: E2E_ROOT,
    env: {
      E2E_API_PORT: String(PORTS.api),
      E2E_API_UPSTREAM: `http://127.0.0.1:${PORTS.worker}`,
      E2E_GAME_PORT: String(PORTS.game),
      E2E_SITE_TLS_PORT: String(PORTS.siteTls),
      E2E_SITE_UPSTREAM: `http://127.0.0.1:${PORTS.site}`,
      E2E_TLS_CERT: cert,
      E2E_TLS_KEY: key,
    },
  });

  if (process.env.E2E_NO_WEBSITE !== "1") {
    start("website", "npx", ["vite", "dev", "--host", "127.0.0.1", "--port", String(PORTS.site), "--strictPort"], {
      cwd: WEBSITE_DIR,
      env: { VITE_API_BASE_URL: API_BASE, VITE_EXTENSION_ID: EXTENSION_ID },
    });
  }

  await waitFor(`http://127.0.0.1:${PORTS.worker}/health`, "worker");
  await waitFor(`http://127.0.0.1:${PORTS.workerNoFlags}/health`, "worker-noflags");
  await waitFor(`${API_BASE}/health`, "aux");
  await waitFor(`http://127.0.0.1:${PORTS.game}/games/alpha`, "aux");
  if (process.env.E2E_NO_WEBSITE !== "1") {
    await waitFor(`http://127.0.0.1:${PORTS.site}/`, "website", 180_000);
    // Warm up the invite route (first SSR compile is slow).
    await fetch(`http://127.0.0.1:${PORTS.site}/add/warmup0000000000000`).catch(() => undefined);
  }
  writeFileSync(join(RUN_DIR, "pids.json"), JSON.stringify(children.map((c) => c.pid)));
  log(`ready (logs in ${RUN_DIR}, temp ${TMP_ROOT})`);

  return async () => {
    for (const c of children) {
      try {
        if (c.pid) process.kill(-c.pid, "SIGTERM");
      } catch {
        /* already gone */
      }
    }
    await new Promise((r) => setTimeout(r, 1500));
    for (const c of children) {
      try {
        if (c.pid) process.kill(-c.pid, "SIGKILL");
      } catch {
        /* already gone */
      }
    }
    rmSync(PROFILES_DIR, { recursive: true, force: true });
    if (process.env.E2E_KEEP_TMP !== "1") {
      rmSync(join(RUN_DIR, "worker-state"), { recursive: true, force: true });
      rmSync(join(RUN_DIR, "worker-noflags-state"), { recursive: true, force: true });
    }
    log("stopped all servers");
  };
}
