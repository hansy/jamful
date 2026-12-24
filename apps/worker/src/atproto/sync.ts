import { toHex } from "../bytes";
import { isUniqueViolation } from "../db";
import { logWorkerError } from "../public-errors";
import { accountCreated } from "./changes";
import {
  atprotoConfig,
  FOLLOW_COLLECTION,
  FRIEND_COLLECTION,
  PRIVATE_SPACE_KEY,
  PRIVATE_SPACE_TYPE,
  SAVED_COLLECTION,
  type AtprotoConfig,
} from "./config";
import { open, seal } from "./crypto";
import { handleFor } from "./handles";
import { adminAuth, isHandleRefused, PdsError, xrpc } from "./pds";

/**
 * Gives each signed-up user an AT Protocol account and keeps its records in
 * line with D1. One sync per user runs at a time. Anything that fails stays
 * marked and is tried again by the cron trigger, so a request never waits on,
 * or fails because of, the AT Protocol server.
 */

const LEASE_MS = 2 * 60 * 1000;
const SESSION_MS = 90 * 60 * 1000; // the server's last 2 hours
const MAX_RETRY_MS = 6 * 60 * 60 * 1000;
const HANDLE_ATTEMPTS = 5;
/** The server takes at most 200 private writes at once. */
const PRIVATE_BATCH = 200;
/** Public writes go one at a time, each a subrequest. */
const PUBLIC_BATCH = 40;
const MAX_PASSES = 5;
const CRON_ACCOUNTS = 20;

type Account = {
  user_id: string;
  did: string | null;
  handle: string | null;
  handle_username: string | null;
  password_enc: string | null;
  session_enc: string | null;
  session_expires_at: number;
  space: string | null;
  failures: number;
  username: string;
};

type Session = { did: string; accessJwt: string };

export async function syncAccount(env: Env, userId: string): Promise<void> {
  const config = atprotoConfig(env);
  if (!config) return;
  const db = env.JAMFUL_D1;
  const now = Date.now();
  const leased = await db
    .prepare(
      `UPDATE atproto_accounts SET lease_until = ?
      WHERE user_id = ? AND lease_until < ? AND next_sync_at <= ? RETURNING user_id`,
    )
    .bind(now + LEASE_MS, userId, now, now)
    .first();
  if (!leased) return;
  try {
    const sync = await Sync.load(config, db, userId);
    if (!sync) return;
    await sync.run();
    await db
      .prepare(
        `UPDATE atproto_accounts SET lease_until = 0, failures = 0,
          next_sync_at = CASE
            WHEN EXISTS (SELECT 1 FROM atproto_dirty d WHERE d.user_id = atproto_accounts.user_id)
              OR handle_username IS NOT (SELECT username_norm FROM users u WHERE u.id = atproto_accounts.user_id)
            THEN ? ELSE NULL END
        WHERE user_id = ?`,
      )
      .bind(Date.now(), userId)
      .run();
  } catch (error) {
    logWorkerError("atproto sync failed", error, { userId });
    await db
      .prepare(
        `UPDATE atproto_accounts SET lease_until = 0, failures = failures + 1,
          next_sync_at = ? + MIN(${MAX_RETRY_MS}, 60000 * (1 << MIN(failures, 10)))
        WHERE user_id = ?`,
      )
      .bind(Date.now(), userId)
      .run();
  }
}

class Sync {
  private constructor(
    private readonly config: AtprotoConfig,
    private readonly db: D1Database,
    private readonly account: Account,
  ) {}

  static async load(config: AtprotoConfig, db: D1Database, userId: string): Promise<Sync | null> {
    const account = await db
      .prepare(
        `SELECT a.*, u.username_norm AS username FROM atproto_accounts a JOIN users u ON u.id = a.user_id
        WHERE a.user_id = ?`,
      )
      .bind(userId)
      .first<Account>();
    return account ? new Sync(config, db, account) : null;
  }

  async run(): Promise<void> {
    if (!this.account.did && !(await this.createAccount())) return;
    if (this.account.handle_username !== this.account.username) await this.rename();
    if (!this.account.space) await this.createSpace();
    for (let pass = 0; pass < MAX_PASSES; pass += 1) {
      const pushed = (await this.pushPrivate()) + (await this.pushFollows());
      if (!pushed) return;
      await this.update({ lease_until: Date.now() + LEASE_MS });
    }
  }

  private async update(fields: Record<string, string | number | null>): Promise<boolean> {
    const names = Object.keys(fields);
    const result = await this.db
      .prepare(`UPDATE atproto_accounts SET ${names.map((name) => `${name} = ?`).join(", ")} WHERE user_id = ?`)
      .bind(...names.map((name) => fields[name]!), this.account.user_id)
      .run();
    return result.meta.changes > 0;
  }

  // ---- Account ---------------------------------------------------------------

  /** False when the user was deleted meanwhile. */
  private async createAccount(): Promise<boolean> {
    const { config, account } = this;
    let password: string;
    let session: Session | null = null;
    if (account.password_enc && account.handle) {
      // An earlier try may have got through without us hearing back.
      password = await open(config.accountKey, account.user_id, account.password_enc);
      session = await this.signIn(account.handle, password).catch((error) => {
        if (error instanceof PdsError && error.status === 401) return null;
        throw error;
      });
    } else {
      password = toHex(crypto.getRandomValues(new Uint8Array(32)));
      await this.takeHandle(0, { password_enc: await seal(config.accountKey, account.user_id, password) });
    }

    for (let attempt = 1; !session; attempt += 1) {
      const { code } = await xrpc<{ code: string }>(config, "com.atproto.server.createInviteCode", {
        auth: adminAuth(config),
        body: { useCount: 1 },
      });
      try {
        session = await xrpc<Session>(config, "com.atproto.server.createAccount", {
          body: {
            handle: account.handle,
            password,
            inviteCode: code,
            // The server insists on an address. Jamful doesn't keep people's own, so this one goes nowhere.
            email: `${account.user_id.replace(/^usr_/, "")}@users.jamful.social`,
          },
        });
      } catch (error) {
        if (!isHandleRefused(error) || attempt >= HANDLE_ATTEMPTS) throw error;
        await this.takeHandle(attempt);
      }
    }

    const [saved] = await this.db.batch([
      this.db
        .prepare(`UPDATE atproto_accounts SET did = ? WHERE user_id = ?`)
        .bind(session.did, account.user_id),
      ...accountCreated(this.db, account.user_id),
    ]);
    if (!saved?.meta.changes) {
      await deleteFromPds(config, session.did);
      return false;
    }
    account.did = session.did;
    await this.keepSession(session);
    return true;
  }

  private async takeHandle(attempt: number, extra: Record<string, string> = {}): Promise<void> {
    const handle = handleFor(this.account.username, this.config.handleDomain, attempt);
    try {
      await this.update({ handle, handle_username: this.account.username, ...extra });
    } catch (error) {
      // Another user holds it here. Digits will tell them apart.
      if (!isUniqueViolation(error) || attempt >= HANDLE_ATTEMPTS) throw error;
      return this.takeHandle(attempt + 1, extra);
    }
    this.account.handle = handle;
    this.account.handle_username = this.account.username;
  }

  private async rename(): Promise<void> {
    const { account, config } = this;
    for (let attempt = 0; ; attempt += 1) {
      const handle = handleFor(account.username, config.handleDomain, attempt);
      try {
        if (handle !== account.handle) await this.call("com.atproto.identity.updateHandle", { body: { handle } });
        await this.update({ handle, handle_username: account.username });
        account.handle = handle;
        account.handle_username = account.username;
        return;
      } catch (error) {
        const refused = isHandleRefused(error) || isUniqueViolation(error);
        if (!refused || attempt + 1 >= HANDLE_ATTEMPTS) throw error;
      }
    }
  }

  private async createSpace(): Promise<void> {
    try {
      await this.call("com.atproto.space.createSpace", {
        body: {
          spaceType: PRIVATE_SPACE_TYPE,
          skey: PRIVATE_SPACE_KEY,
          policy: { $type: "com.atproto.personalspace.policy" },
        },
      });
    } catch (error) {
      if (!(error instanceof PdsError) || error.error !== "SpaceAlreadyExists") throw error;
    }
    const space = `at:space/${this.account.did}/${PRIVATE_SPACE_TYPE}/${PRIVATE_SPACE_KEY}`;
    await this.update({ space });
    this.account.space = space;
  }

  // ---- Session ---------------------------------------------------------------

  private signIn(identifier: string, password: string): Promise<Session> {
    return xrpc<Session>(this.config, "com.atproto.server.createSession", { body: { identifier, password } });
  }

  private async keepSession(session: Session): Promise<string> {
    const session_enc = await seal(this.config.accountKey, this.account.user_id, session.accessJwt);
    const session_expires_at = Date.now() + SESSION_MS;
    await this.update({ session_enc, session_expires_at });
    Object.assign(this.account, { session_enc, session_expires_at });
    return session.accessJwt;
  }

  private async token(): Promise<string> {
    const { account, config } = this;
    if (account.session_enc && account.session_expires_at > Date.now()) {
      return open(config.accountKey, account.user_id, account.session_enc);
    }
    const password = await open(config.accountKey, account.user_id, account.password_enc!);
    return this.keepSession(await this.signIn(account.did!, password));
  }

  /** A call as the user. Signs in again once if the kept session no longer works. */
  private async call<T = unknown>(
    method: string,
    call: { params?: Record<string, string>; body?: unknown },
  ): Promise<T> {
    try {
      return await xrpc<T>(this.config, method, { ...call, auth: `Bearer ${await this.token()}` });
    } catch (error) {
      const refused =
        error instanceof PdsError &&
        (error.status === 401 || error.error === "ExpiredToken" || error.error === "InvalidToken");
      if (!refused) throw error;
      this.account.session_enc = null;
      return xrpc<T>(this.config, method, { ...call, auth: `Bearer ${await this.token()}` });
    }
  }

  // ---- Records ---------------------------------------------------------------

  /** Saved games and friends. Returns how many were brought in line. */
  private async pushPrivate(): Promise<number> {
    const { db, account } = this;
    const rows = await db
      .prepare(
        `SELECT d.kind, d.key, d.version, g.url, g.title, COALESCE(g.saved_at, f.created_at) AS at
        FROM atproto_dirty d
        LEFT JOIN saved_games g ON d.kind = 'saved' AND g.user_id = d.user_id AND g.key = d.key
        LEFT JOIN atproto_accounts s ON d.kind = 'friend' AND s.did = d.key
        LEFT JOIN friendships f ON f.user_id = d.user_id AND f.friend_user_id = s.user_id
        WHERE d.user_id = ? AND d.kind IN ('saved', 'friend') LIMIT ${PRIVATE_BATCH}`,
      )
      .bind(account.user_id)
      .all<Dirty & { url: string | null; title: string | null }>();
    if (!rows.results.length) return 0;

    // The server refuses to create what exists, or to update or delete what doesn't.
    const existing = await this.privateRecords();
    const writes = rows.results.flatMap((row) => {
      const collection = row.kind === "saved" ? SAVED_COLLECTION : FRIEND_COLLECTION;
      const exists = existing.has(`${collection}/${row.key}`);
      if (row.at === null) {
        return exists ? [{ $type: "com.atproto.space.applyWrites#delete", collection, rkey: row.key }] : [];
      }
      const createdAt = new Date(row.at).toISOString();
      return [
        {
          $type: `com.atproto.space.applyWrites#${exists ? "update" : "create"}`,
          collection,
          rkey: row.key,
          value:
            row.kind === "saved"
              ? { $type: collection, url: row.url, title: row.title, createdAt }
              : { $type: collection, subject: row.key, createdAt },
        },
      ];
    });
    if (writes.length) {
      await this.call("com.atproto.space.applyWrites", {
        body: { space: account.space, repo: account.did, writes },
      });
    }
    await this.settle(rows.results);
    return rows.results.length;
  }

  private async privateRecords(): Promise<Set<string>> {
    const found = new Set<string>();
    let cursor: string | undefined;
    do {
      const page: { cursor?: string; records: { collection: string; rkey: string }[] } = await this.call(
        "com.atproto.space.listRecords",
        {
          params: {
            space: this.account.space!,
            repo: this.account.did!,
            limit: "1000",
            excludeValues: "true",
            ...(cursor ? { cursor } : {}),
          },
        },
      );
      for (const record of page.records) found.add(`${record.collection}/${record.rkey}`);
      cursor = page.records.length ? page.cursor : undefined;
    } while (cursor);
    return found;
  }

  private async pushFollows(): Promise<number> {
    const { db, account } = this;
    const rows = await db
      .prepare(
        `SELECT d.kind, d.key, d.version, f.created_at AS at
        FROM atproto_dirty d
        LEFT JOIN atproto_accounts s ON s.did = d.key
        LEFT JOIN follows f ON f.follower_user_id = d.user_id AND f.followed_user_id = s.user_id
        WHERE d.user_id = ? AND d.kind = 'follow' LIMIT ${PUBLIC_BATCH}`,
      )
      .bind(account.user_id)
      .all<Dirty>();
    for (const row of rows.results) {
      const record = { repo: account.did, collection: FOLLOW_COLLECTION, rkey: row.key };
      if (row.at === null) {
        await this.call("com.atproto.repo.deleteRecord", { body: record });
      } else {
        await this.call("com.atproto.repo.putRecord", {
          body: {
            ...record,
            record: { $type: FOLLOW_COLLECTION, subject: row.key, createdAt: new Date(row.at).toISOString() },
          },
        });
      }
    }
    await this.settle(rows.results);
    return rows.results.length;
  }

  /** Clears the marks just handled, except any that changed again meanwhile. */
  private async settle(rows: Dirty[]): Promise<void> {
    if (!rows.length) return;
    await this.db
      .prepare(
        `DELETE FROM atproto_dirty WHERE user_id = ? AND kind || '/' || key || '/' || version IN
        (SELECT value FROM json_each(?))`,
      )
      .bind(this.account.user_id, JSON.stringify(rows.map((row) => `${row.kind}/${row.key}/${row.version}`)))
      .run();
  }
}

type Dirty = { kind: "saved" | "friend" | "follow"; key: string; version: number; at: number | null };

async function deleteFromPds(config: AtprotoConfig, did: string): Promise<void> {
  await xrpc(config, "com.atproto.admin.deleteAccount", { auth: adminAuth(config), body: { did } });
}

async function deleteAccounts(env: Env, config: AtprotoConfig): Promise<void> {
  const db = env.JAMFUL_D1;
  const due = await db
    .prepare(`SELECT did FROM atproto_deletions WHERE next_attempt_at <= ? LIMIT ${CRON_ACCOUNTS}`)
    .bind(Date.now())
    .all<{ did: string }>();
  for (const { did } of due.results) {
    try {
      await deleteFromPds(config, did);
      await db.prepare(`DELETE FROM atproto_deletions WHERE did = ?`).bind(did).run();
    } catch (error) {
      logWorkerError("atproto account deletion failed", error, { did });
      await db
        .prepare(
          `UPDATE atproto_deletions SET failures = failures + 1,
            next_attempt_at = ? + MIN(${MAX_RETRY_MS}, 60000 * (1 << MIN(failures, 10))) WHERE did = ?`,
        )
        .bind(Date.now(), did)
        .run();
    }
  }
}

/** Cron: whatever is due, including anything a request left unfinished. */
export async function syncDue(env: Env): Promise<void> {
  const config = atprotoConfig(env);
  if (!config) return;
  await deleteAccounts(env, config);
  const now = Date.now();
  const due = await env.JAMFUL_D1.prepare(
    `SELECT user_id FROM atproto_accounts WHERE next_sync_at <= ? AND lease_until < ?
    ORDER BY next_sync_at LIMIT ${CRON_ACCOUNTS}`,
  )
    .bind(now, now)
    .all<{ user_id: string }>();
  for (const { user_id } of due.results) await syncAccount(env, user_id);
}

/** Syncs these users once the response is sent. */
export function syncSoon(c: { env: Env; ctx: ExecutionContext }, ...userIds: string[]): void {
  if (!atprotoConfig(c.env)) return;
  c.ctx.waitUntil(Promise.all(userIds.map((id) => syncAccount(c.env, id))));
}

/** Removes deleted users' accounts once the response is sent. */
export function deleteAccountsSoon(c: { env: Env; ctx: ExecutionContext }): void {
  const config = atprotoConfig(c.env);
  if (config) c.ctx.waitUntil(deleteAccounts(c.env, config));
}

/** `GET https://<name>.<handleDomain>/.well-known/atproto-did`, how other servers check a handle. */
export async function resolveHandle(env: Env, url: URL): Promise<Response | null> {
  const domain = atprotoConfig(env)?.handleDomain;
  if (!domain || url.pathname !== "/.well-known/atproto-did" || !url.hostname.endsWith(`.${domain}`)) return null;
  const row = await env.JAMFUL_D1.prepare(`SELECT did FROM atproto_accounts WHERE handle = ? AND did IS NOT NULL`)
    .bind(url.hostname.toLowerCase())
    .first<{ did: string }>();
  return row
    ? new Response(row.did, { headers: { "Content-Type": "text/plain", "Cache-Control": "max-age=300" } })
    : new Response("Not found", { status: 404 });
}
