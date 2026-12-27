/** What the stores would get: which permissions each build asks for, and nothing meant for development. */
import { exec } from "node:child_process";
import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { expect, test } from "@playwright/test";

const ROOT = resolve(__dirname, "..", "..");
const EXTENSION = join(ROOT, "apps", "extension");
const DEV_ONLY = [/e2eTabId/, /https:\/\/jamful\.localhost/, /\/v2\/dev\/outbox/, /WXT_E2E/, /http:\/\/localhost\/\*/];

async function build(script: string, output: string) {
  await promisify(exec)(`bun run ${script}`, {
    cwd: EXTENSION,
    env: { ...process.env, WXT_API_BASE_URL: "https://api.jamful.social", WXT_E2E: "" },
  });
  const dir = join(EXTENSION, ".output", output);
  const hits = readdirSync(dir, { recursive: true, encoding: "utf8" })
    .filter((file) => /\.(js|html|json)$/.test(file))
    .flatMap((file) => {
      const text = readFileSync(join(dir, file), "utf8");
      return DEV_ONLY.filter((needle) => needle.test(text)).map((needle) => `${file}: ${needle}`);
    });
  expect(hits, "nothing meant for development").toEqual([]);
  return JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));
}

for (const [browser, script, output] of [
  ["Chrome", "build", "chrome-mv3"],
  ["Firefox", "build:firefox", "firefox-mv3"],
  ["Safari", "build:safari", "safari-mv3"],
] as const) {
  test(`the ${browser} build asks for no access to sites`, async () => {
    const manifest = await build(script, output);
    expect(manifest.manifest_version).toBe(3);
    expect([...manifest.permissions].sort()).toEqual(["activeTab", "alarms", "storage"]);
    for (const key of ["host_permissions", "optional_permissions", "optional_host_permissions", "content_scripts", "web_accessible_resources"]) {
      expect(manifest[key], key).toBeUndefined();
    }
    if (browser === "Firefox") {
      expect(manifest.externally_connectable).toBeUndefined();
      expect(manifest.browser_specific_settings.gecko.data_collection_permissions).toMatchObject({ required: ["none"], optional: expect.arrayContaining(["browsingActivity"]) });
    } else {
      expect(manifest.externally_connectable).toEqual({ matches: ["https://jamful.social/*"] });
    }
  });
}

test("the deployed server never turns on development flags", () => {
  const config = readFileSync(join(ROOT, "apps", "worker", "wrangler.jsonc"), "utf8").replace(/\/\/.*$/gm, "");
  for (const flag of ["EMAIL_DEV_OUTBOX", "ALLOW_INSECURE_GAME_URLS", "DEV_RELAX_RATE_LIMITS"]) expect(config).not.toContain(flag);
});
