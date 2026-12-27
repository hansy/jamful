import { defineConfig } from "@playwright/test";

export default defineConfig({ testDir: "./tests", fullyParallel: true, workers: 3, timeout: 120_000, reporter: "list" });
