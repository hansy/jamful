/**
 * Builds what Mozilla's add-on store asks for: the package, and the source code it was built from with steps
 * to rebuild it. Mozilla compares the two, and they have to be the same.
 * Run: bun run zip:extension:firefox
 */
import { execFileSync } from "node:child_process";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { loadEnv } from "../apps/extension/node_modules/vite";

const root = fileURLToPath(new URL("..", import.meta.url));
const extension = join(root, "apps/extension");
const sources = [
  "package.json", "bun.lock", "tsconfig.base.json", "apps/extension", "packages",
  // The lockfile covers these too.
  "apps/website/package.json", "apps/worker/package.json",
  ":!apps/extension/store", ":!apps/extension/safari",
];

const run = (command: string, args: string[], cwd = root) => execFileSync(command, args, { cwd, encoding: "utf-8" });

const { version } = JSON.parse(await readFile(join(extension, "package.json"), "utf-8")) as { version: string };
const { packageManager } = JSON.parse(await readFile(join(root, "package.json"), "utf-8")) as { packageManager: string };

// Only the settings the build reads. Each of them ends up in the package, so none is secret.
const env = loadEnv("production", extension, ["WXT_API_BASE_URL", "WXT_SITE_URL", "WXT_COVERS_BASE_URL", "WXT_POSTHOG_"]);
const settings = Object.entries(env).map(([name, value]) => `${name}=${value}\n`).join("");

run("bun", ["run", "zip:firefox"], extension);

const readme = `# Jamful ${version} for Firefox: how to rebuild it

You need Linux or macOS, Node.js 22 or later, and Bun ${packageManager.split("@")[1]} (open source, https://bun.sh):

    npm install -g ${packageManager}

Then, in this folder:

    bun install --frozen-lockfile
    bun run build:extension:firefox

The result is in \`apps/extension/.output/firefox-mv3\`. The settings it was built with are in
\`apps/extension/.env.production\`. They are public addresses and a public key, all of them in the package too.

Jamful's own code is in \`apps/extension\` and \`packages\`. Everything else comes from npm, at the versions in \`bun.lock\`.
`;

const out = join(extension, ".output", `jamful-extension-${version}-firefox-sources.zip`);
const files = run("git", ["ls-files", "--cached", "--others", "--exclude-standard", "-z", "--", ...sources]).split("\0").filter(Boolean);
const dir = await mkdtemp(join(tmpdir(), "jamful-sources-"));
try {
  for (const file of files) await cp(join(root, file), join(dir, file));
  await writeFile(join(dir, "README.md"), readme);
  await writeFile(join(dir, "apps/extension/.env.production"), settings);
  await rm(out, { force: true });
  run("zip", ["-qrX", out, "."], dir);
} finally {
  await rm(dir, { recursive: true, force: true });
}
console.log(`Wrote .output/jamful-extension-${version}-firefox.zip and ${files.length + 2} source files beside it.`);
