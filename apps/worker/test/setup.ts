import { applyD1Migrations, env } from "cloudflare:test";

// Storage is isolated per test file, so every file starts from a migrated, empty database.
await applyD1Migrations(env.JAMFUL_D1, env.TEST_MIGRATIONS);
