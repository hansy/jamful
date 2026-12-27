import { applyD1Migrations } from "cloudflare:test";
import { expect, it } from "vitest";
import { env } from "./helpers";

/** The last migration that is live. Move it on after each deploy. */
const LIVE = "0005_usage.sql";

/** D1 enforces foreign keys, so a migration that remakes `users` could take everyone's friends with it. */
it("migrations not live yet keep the people, friends and presence already there", async () => {
  const db = env.MIGRATION_TEST_DB;
  const live = env.TEST_MIGRATIONS.findIndex((m) => m.name === LIVE) + 1;
  expect(live).toBeGreaterThan(0);
  await applyD1Migrations(db, env.TEST_MIGRATIONS.slice(0, live));

  await db.batch([
    db.prepare(`INSERT INTO users (id, username, username_norm, email_hash, x_user_id, avatar_url, created_at, updated_at, last_login_at)
      VALUES ('usr_a','hansy','hansy','hash-a',NULL,'https://img/a.jpg',1,1,1), ('usr_b','gus','gus',NULL,'x2',NULL,2,2,2), ('usr_c','sam','sam','hash-c',NULL,NULL,3,3,3)`),
    db.prepare(`INSERT INTO friendships (user_id, friend_user_id, created_at) VALUES ('usr_a','usr_b',5), ('usr_b','usr_a',5)`),
    db.prepare(`INSERT INTO blocks (blocker_user_id, blocked_user_id, created_at) VALUES ('usr_c','usr_a',6)`),
  ]);

  await applyD1Migrations(db, env.TEST_MIGRATIONS);

  const rows = async (sql: string) => (await db.prepare(sql).all()).results;
  expect(await rows("SELECT id, username, email_hash, x_user_id FROM users ORDER BY id")).toEqual([
    { id: "usr_a", username: "hansy", email_hash: "hash-a", x_user_id: null },
    { id: "usr_b", username: "gus", email_hash: null, x_user_id: "x2" },
    { id: "usr_c", username: "sam", email_hash: "hash-c", x_user_id: null },
  ]);
  expect(await rows("SELECT user_id, friend_user_id FROM friendships ORDER BY user_id")).toEqual([
    { user_id: "usr_a", friend_user_id: "usr_b" },
    { user_id: "usr_b", friend_user_id: "usr_a" },
  ]);
  expect(await rows("SELECT blocker_user_id FROM blocks")).toEqual([{ blocker_user_id: "usr_c" }]);
  expect(await rows("PRAGMA foreign_key_check")).toEqual([]);

  // Deleting someone still takes what belongs to them along.
  await db.prepare("DELETE FROM users WHERE id = 'usr_a'").run();
  expect(await rows("SELECT * FROM friendships")).toEqual([]);
});
