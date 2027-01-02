/**
 * Builds the Mac app around the Safari extension, ready to upload from Xcode's Organizer.
 * Run: bun run archive:extension:safari
 */
import { execFileSync } from "node:child_process";
import { X509Certificate } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const extension = fileURLToPath(new URL("../apps/extension", import.meta.url));
const { version } = JSON.parse(await readFile(join(extension, "package.json"), "utf-8")) as { version: string };

/** The team this Mac signs for, unless `APPLE_TEAM_ID` names one. It is not in the repo, which is public. */
function team(): string {
  if (process.env.APPLE_TEAM_ID) return process.env.APPLE_TEAM_ID;
  const pem = execFileSync("security", ["find-certificate", "-c", "Apple Development", "-p"], { encoding: "utf-8" });
  const id = /^OU=(.+)$/m.exec(new X509Certificate(pem).subject)?.[1];
  if (!id) throw new Error("No Apple Development certificate. Add your account in Xcode, or set APPLE_TEAM_ID.");
  return id;
}

/** Apple wants a higher one for every upload. */
const build = new Date().toISOString().replace(/\D/g, "").replace(/^(\d{8})(\d{4}).*/, "$1.$2");

execFileSync("bun", ["run", "build:safari"], { cwd: extension, stdio: "inherit" });
execFileSync("xcodebuild", [
  "-quiet", "-project", "safari/Jamful.xcodeproj", "-scheme", "Jamful", "-configuration", "Release",
  "-destination", "generic/platform=macOS", "-derivedDataPath", ".output/xcode", "-archivePath", ".output/Jamful.xcarchive",
  "archive",
  `MARKETING_VERSION=${version}`, `CURRENT_PROJECT_VERSION=${build}`, `DEVELOPMENT_TEAM=${team()}`,
  // Signed for this Mac. Organizer signs it again for the App Store.
  "CODE_SIGN_STYLE=Manual", "CODE_SIGN_IDENTITY=Apple Development",
], { cwd: extension, stdio: "inherit" });
console.log(`Wrote .output/Jamful.xcarchive, version ${version} (${build}).`);
