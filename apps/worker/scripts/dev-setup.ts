import { randomBytes } from "node:crypto";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const workerDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = resolve(workerDir, ".env.local");
const envExamplePath = resolve(workerDir, ".env.example");

function log(message: string): void {
  console.log(`[jamful worker setup] ${message}`);
}

function readEnvValue(source: string, key: string): string | null {
  const match = source.match(new RegExp(`^${key}=(.*)$`, "m"));
  return match ? match[1].trim() : null;
}

function writeEnvValue(source: string, key: string, value: string): string {
  const nextLine = `${key}=${value}`;
  const pattern = new RegExp(`^${key}=.*$`, "m");

  if (pattern.test(source)) {
    return source.replace(pattern, nextLine);
  }

  const separator = source.length === 0 || source.endsWith("\n") ? "" : "\n";
  return `${source}${separator}${nextLine}\n`;
}

function removeEnvKey(source: string, key: string): string {
  return source.replace(new RegExp(`^${key}=.*(?:\\r?\\n|$)`, "m"), "");
}

function ensureEnvFile(): void {
  if (existsSync(envPath)) return;
  copyFileSync(envExamplePath, envPath);
  log("Created .env.local from .env.example.");
}

ensureEnvFile();

let envText = readFileSync(envPath, "utf8");
const original = envText;

// Secrets generated once and kept.
for (const [key, generate, label] of [
  ["JWT_SECRET", () => `dev-only-${randomBytes(32).toString("hex")}`, "a local JWT secret"],
  ["ATPROTO_ACCOUNT_KEY", () => randomBytes(32).toString("hex"), "a local key for Bluesky sessions"],
] as const) {
  const existing = readEnvValue(envText, key);
  if (!existing) {
    envText = writeEnvValue(envText, key, generate());
    log(`Generated ${label} in .env.local.`);
  }
}

// Dev-only flags. Only ever written to .env.local, never to wrangler.jsonc.
// The worker additionally ignores them unless the request host is local.
for (const [key, value] of [
  ["EMAIL_DEV_OUTBOX", "1"],
  ["ALLOW_INSECURE_GAME_URLS", "1"],
  ["DEV_RELAX_RATE_LIMITS", "1"],
  ["SITE_URL", "https://jamful.localhost"],
  ["API_URL", "http://127.0.0.1:8787"],
] as const) {
  if (readEnvValue(envText, key) === null) {
    envText = writeEnvValue(envText, key, value);
    log(`Set ${key}=${value} in .env.local.`);
  }
}

// Social v2 removed refresh-token storage.
for (const key of ["X_REFRESH_TOKEN_ENC_KEY", "X_REFRESH_TOKEN_ENC_KID"]) {
  if (readEnvValue(envText, key) !== null) {
    envText = removeEnvKey(envText, key);
    log(`Removed obsolete ${key} from .env.local.`);
  }
}

if (envText !== original) {
  writeFileSync(envPath, envText);
}

if (!readEnvValue(envText, "X_CLIENT_ID")) {
  log("X_CLIENT_ID is empty. X sign-in will fail until you set it in .env.local.");
}
