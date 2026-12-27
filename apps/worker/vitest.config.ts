import path from "node:path";
import { cloudflareTest, readD1Migrations } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  plugins: [
    cloudflareTest(async () => {
      const migrations = await readD1Migrations(path.join(import.meta.dirname, "migrations"));
      return {
        wrangler: { configPath: "./wrangler.jsonc" },
        miniflare: {
          // Test-only bindings. Requests in tests go to http://localhost, so the
          // dev-only flags below are honored there (see devFlag in src/http.ts).
          // Every value that .env.local may define is pinned here, so a developer's
          // local secrets and dev flags never leak into the test run.
          bindings: {
            TEST_MIGRATIONS: migrations,
            JWT_SECRET: "test-jwt-secret-not-for-production",
            EMAIL_HASH_KEY: "test-email-hash-key",
            EMAIL_DEV_OUTBOX: "1",
            ALLOW_INSECURE_GAME_URLS: "1",
            SITE_URL: "https://jamful.test",
            X_CLIENT_ID: "test-x-client",
            X_CLIENT_SECRET: "",
            GOOGLE_CLIENT_ID: "test-google-client",
            GOOGLE_CLIENT_SECRET: "test-google-secret",
            ATPROTO_PDS_URL: "",
            ATPROTO_PDS_ADMIN_PASSWORD: "",
            ATPROTO_HANDLE_DOMAIN: "",
            ATPROTO_ACCOUNT_KEY: "",
            ATPROTO_CLIENT_KEY: "",
            DEV_RELAX_RATE_LIMITS: "0",
          },
          d1Databases: {
            JAMFUL_D1: "jamful-test",
            // For applying the migrations that are not live yet on top of existing rows.
            MIGRATION_TEST_DB: "jamful-migration-test",
          },
        },
      };
    }),
  ],
  test: {
    setupFiles: ["./test/setup.ts"],
    // Some tests send hundreds of requests, which takes a while on a busy machine.
    testTimeout: 30_000,
  },
});
