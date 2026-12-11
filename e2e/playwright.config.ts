import { join } from "node:path";
import { defineConfig } from "@playwright/test";
import { TMP_ROOT } from "./harness/config";

/**
 * One worker, serial: the specs share one API/D1 instance, the API proxy log, and fixed ports.
 * Each spec launches its own Chromium profiles (one per simulated user) and deletes them.
 */
export default defineConfig({
  testDir: "./tests",
  globalSetup: "./global-setup.ts",
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 180_000,
  expect: { timeout: 10_000 },
  reporter: [["list"], ["json", { outputFile: process.env.E2E_JSON_REPORT ?? join(TMP_ROOT, "report.json") }]],
  outputDir: process.env.E2E_OUTPUT ?? join(TMP_ROOT, "test-results"),
  use: { trace: "off", screenshot: "off", video: "off", actionTimeout: 15_000, navigationTimeout: 30_000 },
});
