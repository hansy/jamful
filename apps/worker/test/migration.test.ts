import { applyD1Migrations } from "cloudflare:test";
import { describe, expect, it } from "vitest";
import { env } from "./helpers";

/**
 * Replays the production upgrade: 0001 schema, real-looking v1 rows, then 0002.
 * D1 enforces foreign keys, so this would lose child rows if 0002 dropped
 * `users` while children still referenced it.
 */
describe("0002_social_v2 migration on seeded v1 data", () => {
  it("preserves users, turns follow edges into friendships/requests, keeps presence", async () => {
    const db = env.MIGRATION_TEST_DB;
    const [m1, m2] = env.TEST_MIGRATIONS;
    expect(m1?.name).toBe("0001_manual_sync_backend.sql");
    expect(m2?.name).toBe("0002_social_v2.sql");

    await applyD1Migrations(db, [m1!]);

    const user = (id: string, xid: string, handle: string, avatar: string, t: number) =>
      db.prepare(
        `INSERT INTO users (id, x_user_id, x_username, display_name, avatar_url, created_at, updated_at, last_login_at, graph_sync_status)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'succeeded')`,
      ).bind(id, xid, handle, `Name ${handle}`, avatar, t, t, t + 1);
    await db.batch([
      user("usr_a", "x1", "Hansy", "https://img/a.jpg", 1),
      user("usr_b", "x2", "Admin", "", 2), // reserved handle
      user("usr_c", "x3", "hansy", "", 3), // same handle, later: loses
      user("usr_d", "x4", "ab", "", 4), // too short
      user("usr_e", "x5", "Cool_Dude_99", "https://img/e.jpg", 5),
      user("usr_f", "x6", "jamful_fan", "", 6), // contains jamful
    ]);
    await db.batch([
      db.prepare(`INSERT INTO jamful_follow_edges VALUES ('usr_a','usr_b','x',10), ('usr_b','usr_a','jamful',11),
        ('usr_a','usr_c','x',12), ('usr_d','usr_a','x',13), ('usr_e','usr_f','jamful',14), ('usr_f','usr_e','x',15)`),
      db.prepare(`INSERT INTO presence_current VALUES ('usr_b','sess-1','beatbackgame.com',100,101)`),
      db.prepare(`INSERT INTO oauth_credentials VALUES ('usr_a','x','x1','ciphertext','iv','v1','follows.read',1)`),
      db.prepare(`INSERT INTO graph_sync_runs VALUES ('run1','usr_a','initial','succeeded',1,1,1,2,NULL,NULL)`),
      db.prepare(`INSERT INTO notifications VALUES ('n1','usr_a','friend_started_session','usr_b','sess-1','beatbackgame.com',1,NULL)`),
    ]);

    await applyD1Migrations(db, [m1!, m2!]);

    const users = await db
      .prepare(
        `SELECT id, username, username_norm, username_is_generated, username_changed_at, x_user_id, x_username,
          email_hash, friend_request_policy, avatar_url, created_at, last_login_at
        FROM users ORDER BY created_at`,
      )
      .all<Record<string, unknown>>();
    expect(users.results).toHaveLength(6);
    const byId = Object.fromEntries(users.results.map((u) => [u.id, u]));
    expect(byId.usr_a).toMatchObject({ username: "hansy", username_is_generated: 0, x_user_id: "x1", x_username: "Hansy", avatar_url: "https://img/a.jpg", created_at: 1, last_login_at: 2, email_hash: null, friend_request_policy: "anyone", username_changed_at: null });
    expect(byId.usr_e).toMatchObject({ username: "cool_dude_99", username_is_generated: 0 });
    for (const id of ["usr_b", "usr_c", "usr_d", "usr_f"]) {
      expect(byId[id]!.username, id).toMatch(/^[a-z]+-[a-z]+-\d{3,4}$/);
      expect(byId[id]!.username_is_generated, id).toBe(1);
      expect(byId[id]!.username_norm, id).toBe(byId[id]!.username);
      expect(byId[id]!.avatar_url, id).toBeNull();
    }
    expect(new Set(users.results.map((u) => u.username)).size).toBe(6);

    const friendships = await db.prepare("SELECT user_id, friend_user_id FROM friendships ORDER BY user_id, friend_user_id").all();
    expect(friendships.results).toEqual([
      { user_id: "usr_a", friend_user_id: "usr_b" },
      { user_id: "usr_b", friend_user_id: "usr_a" },
      { user_id: "usr_e", friend_user_id: "usr_f" },
      { user_id: "usr_f", friend_user_id: "usr_e" },
    ]);
    const requests = await db.prepare("SELECT from_user_id, to_user_id, created_at FROM friend_requests ORDER BY from_user_id").all();
    expect(requests.results).toEqual([
      { from_user_id: "usr_a", to_user_id: "usr_c", created_at: 12 },
      { from_user_id: "usr_d", to_user_id: "usr_a", created_at: 13 },
    ]);
    const presence = await db.prepare("SELECT user_id, session_id, url, started_at FROM presence_current").all();
    expect(presence.results).toEqual([{ user_id: "usr_b", session_id: "sess-1", url: "https://beatbackgame.com", started_at: 100 }]);

    const tables = (await db.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all<{ name: string }>()).results.map((t) => t.name);
    for (const gone of ["oauth_credentials", "graph_sync_runs", "jamful_follow_edges", "notifications", "users_v2", "mig_follow_edges", "mig_presence"]) {
      expect(tables).not.toContain(gone);
    }
    for (const table of ["friendships", "friend_requests", "blocks", "invites", "email_codes", "username_holds", "rate_limits", "dev_email_outbox", "presence_current"]) {
      expect(tables).toContain(table);
    }

    // 0003 adds friend_requests.hidden, defaulting migrated requests to visible.
    await applyD1Migrations(db, env.TEST_MIGRATIONS);
    const hidden = await db.prepare("SELECT from_user_id, hidden FROM friend_requests ORDER BY from_user_id").all();
    expect(hidden.results).toEqual([
      { from_user_id: "usr_a", hidden: 0 },
      { from_user_id: "usr_d", hidden: 0 },
    ]);

    // Foreign keys point at the rebuilt users table: deleting a user cascades.
    await db.prepare("DELETE FROM users WHERE id = 'usr_a'").run();
    const left = await db.prepare("SELECT COUNT(*) AS n FROM friendships WHERE user_id = 'usr_a' OR friend_user_id = 'usr_a'").first<{ n: number }>();
    expect(left?.n).toBe(0);
    const reqLeft = await db.prepare("SELECT COUNT(*) AS n FROM friend_requests WHERE from_user_id = 'usr_a' OR to_user_id = 'usr_a'").first<{ n: number }>();
    expect(reqLeft?.n).toBe(0);
    const fkCheck = await db.prepare("PRAGMA foreign_key_check").all();
    expect(fkCheck.results).toEqual([]);

    // Unique constraints: x_user_id unique when present, many NULLs allowed.
    await db.prepare(
      `INSERT INTO users (id, username, username_norm, created_at, updated_at, last_login_at) VALUES ('n1','a-b-100x','a-b-100x',1,1,1), ('n2','a-b-101x','a-b-101x',1,1,1)`,
    ).run();
    await expect(
      db.prepare(`INSERT INTO users (id, username, username_norm, x_user_id, created_at, updated_at, last_login_at) VALUES ('n3','zz1','zz1','x5',1,1,1)`).run(),
    ).rejects.toThrow(/UNIQUE/);
  });
});
