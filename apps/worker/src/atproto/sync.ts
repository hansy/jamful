import { toHex } from "../bytes";
import { isUniqueViolation } from "../db";
import { logWorkerError } from "../public-errors";
import { accountCreated } from "./changes";
import { openOwnSession, type OwnSession } from "./client";
import {
  atprotoConfig,
  CURATED_COLLECTION,
  FOLLOW_COLLECTION,
  FRIEND_COLLECTION,
  PRIVATE_SPACE_KEY,
  PRIVATE_SPACE_TYPE,
  SAVED_COLLECTION,
  type AtprotoConfig,
  type PdsConfig,
} from "./config";
import { open, seal } from "./crypto";
import { handleFor } from "./handles";
import { adminAuth, isHandleRefused, jamfulPds, PdsError, xrpc, type Send } from "./pds";

/**
 * Keeps the records in people's AT Protocol accounts in line with D1: their own,
 * or one Jamful makes for them if it runs a server. Without a server, people who
 * didn't bring an account are left as due, so that adding one later finds them. One sync per user runs at a time. Anything that fails stays
 * marked and is tried again by the cron trigger, so a request never waits on,
 * or fails because of, the AT Protocol server.
 */

const LEASE_MS = 2 * 60 * 1000;
const SESSION_MS = 90 * 60 * 1000; // the server's last 2 hours
const MAX_RETRY_MS = 6 * 60 * 60 * 1000;
const HANDLE_ATTEMPTS = 5;
/** Servers take at most 200 writes at once. */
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
  /** The user's own account, which Jamful only visits. */
  own: number;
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
      WHERE user_id = ? AND lease_until < ? AND next_sync_at <= ?
        AND (? OR EXISTS (SELECT 1 FROM users u WHERE u.id = atproto_accounts.user_id AND u.atproto_did IS NOT NULL))
      RETURNING user_id`,
    )
    .bind(now + LEASE_MS, userId, now, now, config.pds ? 1 : 0)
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
            -- Someone's own account that no longer lets Jamful in. Signing in with it again picks this up.
            WHEN password_enc IS NULL AND session_enc IS NULL THEN NULL
            WHEN EXISTS (SELECT 1 FROM atproto_dirty d WHERE d.user_id = atproto_accounts.user_id)
              OR handle IS NOT NULL AND handle_username IS NOT (SELECT username_norm FROM users u WHERE u.id = atproto_accounts.user_id)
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
  private own: OwnSession | null = null;

  private constructor(
    private readonly config: AtprotoConfig,
    private readonly db: D1Database,
    private readonly account: Account,
  ) {}

  static async load(config: AtprotoConfig, db: D1Database, userId: string): Promise<Sync | null> {
    const account = await db
      .prepare(
        `SELECT a.*, u.username_norm AS username, u.atproto_did IS NOT NULL AS own FROM atproto_accounts a JOIN users u ON u.id = a.user_id
        WHERE a.user_id = ?`,
      )
      .bind(userId)
      .first<Account>();
    return account ? new Sync(config, db, account) : null;
  }

  async run(): Promise<void> {
    if (this.account.own) {
      if (!this.account.session_enc) return;
    } else {
      if (!this.account.did && !(await this.createAccount())) return;
      if (this.account.handle_username !== this.account.username) await this.rename();
    }
    try {
      await this.push();
    } catch (error) {
      // Access to their own account ended on the way. There is nothing to try again.
      if (!this.account.own || this.account.session_enc) throw error;
    }
  }

  private async push(): Promise<void> {
    const hasPrivate = this.account.space !== null || (await this.createSpace());
    for (let pass = 0; pass < MAX_PASSES; pass += 1) {
      const pushed = (hasPrivate ? await this.pushPrivate() : await this.dropPrivate()) + (await this.pushPublic());
      if (!pushed) return;
      await this.update({ lease_until: Date.now() + LEASE_MS });
    }
  }

  /** Leaves the row alone if the user moved to another account meanwhile. */
  private async update(fields: Record<string, string | number | null>): Promise<boolean> {
    const names = Object.keys(fields);
    const result = await this.db
      .prepare(`UPDATE atproto_accounts SET ${names.map((name) => `${name} = ?`).join(", ")} WHERE user_id = ? AND did IS ?`)
      .bind(...names.map((name) => fields[name]!), this.account.user_id, this.account.did)
      .run();
    return result.meta.changes > 0;
  }

  // ---- Account ---------------------------------------------------------------

  /** False when the user was deleted, or connected an account of their own, meanwhile. */
  private async createAccount(): Promise<boolean> {
    const { config, account, pds } = this;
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
      const { code } = await xrpc<{ code: string }>(jamfulPds(pds), "com.atproto.server.createInviteCode", {
        auth: adminAuth(pds),
        body: { useCount: 1 },
      });
      try {
        session = await xrpc<Session>(jamfulPds(pds), "com.atproto.server.createAccount", {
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
        .prepare(`UPDATE atproto_accounts SET did = ? WHERE user_id = ? AND did IS NULL`)
        .bind(session.did, account.user_id),
      ...accountCreated(this.db, account.user_id),
    ]);
    if (!saved?.meta.changes) {
      await deleteFromPds(pds, session.did);
      return false;
    }
    account.did = session.did;
    await this.keepSession(session);
    return true;
  }

  /** Only for accounts Jamful runs. */
  private get pds(): PdsConfig {
    if (!this.config.pds) throw new Error("no server for accounts");
    return this.config.pds;
  }

  private async takeHandle(attempt: number, extra: Record<string, string> = {}): Promise<void> {
    const handle = handleFor(this.account.username, this.pds.handleDomain, attempt);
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
    const { account, pds } = this;
    for (let attempt = 0; ; attempt += 1) {
      const handle = handleFor(account.username, pds.handleDomain, attempt);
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

  /** False when the account's host has no private storage, or wasn't allowed to use it. */
  private async createSpace(): Promise<boolean> {
    if (this.account.own && !(await this.openOwn()).hasPrivate) return false;
    try {
      await this.call("com.atproto.space.createSpace", {
        body: {
          spaceType: PRIVATE_SPACE_TYPE,
          skey: PRIVATE_SPACE_KEY,
          policy: { $type: "com.atproto.personalspace.policy" },
        },
      });
    } catch (error) {
      if (!(error instanceof PdsError)) throw error;
      if (this.account.own && (error.status === 501 || error.status === 404)) return false;
      if (error.error !== "SpaceAlreadyExists") throw error;
    }
    const space = `at:space/${this.account.did}/${PRIVATE_SPACE_TYPE}/${PRIVATE_SPACE_KEY}`;
    await this.update({ space });
    this.account.space = space;
    return true;
  }

  // ---- Session ---------------------------------------------------------------

  private signIn(identifier: string, password: string): Promise<Session> {
    return xrpc<Session>(jamfulPds(this.pds), "com.atproto.server.createSession", { body: { identifier, password } });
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

  private async openOwn(): Promise<OwnSession> {
    const { config, account } = this;
    if (!config.client) throw new Error("own accounts are not set up");
    this.own ??= await openOwnSession(
      { ...config, client: config.client },
      account.user_id,
      account.did!,
      account.session_enc!,
      async (session_enc) => {
        account.session_enc = session_enc;
        await this.update({ session_enc });
      },
    );
    return this.own;
  }

  /** A call as the user. Signs in again once if the kept session no longer works. */
  private async call<T = unknown>(
    method: string,
    call: { params?: Record<string, string>; body?: unknown },
  ): Promise<T> {
    if (this.account.own) return xrpc<T>((await this.openOwn()).fetch, method, call);
    const send = jamfulPds(this.pds);
    try {
      return await xrpc<T>(send, method, { ...call, auth: `Bearer ${await this.token()}` });
    } catch (error) {
      const refused =
        error instanceof PdsError &&
        (error.status === 401 || error.error === "ExpiredToken" || error.error === "InvalidToken");
      if (!refused) throw error;
      this.account.session_enc = null;
      return xrpc<T>(send, method, { ...call, auth: `Bearer ${await this.token()}` });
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

  /** Nowhere to put saved games and friends, so they stay with Jamful alone. */
  private async dropPrivate(): Promise<number> {
    await this.db
      .prepare(`DELETE FROM atproto_dirty WHERE user_id = ? AND kind IN ('saved', 'friend')`)
      .bind(this.account.user_id)
      .run();
    return 0;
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

  /** Follows and curated games. */
  private async pushPublic(): Promise<number> {
    const { db, account } = this;
    const rows = await db
      .prepare(
        `SELECT d.kind, d.key, d.version, g.url, COALESCE(g.curated_at, f.created_at) AS at
        FROM atproto_dirty d
        LEFT JOIN saved_games g ON d.kind = 'curated' AND g.user_id = d.user_id AND g.curated_key = d.key
        LEFT JOIN atproto_accounts s ON d.kind = 'follow' AND s.did = d.key
        LEFT JOIN follows f ON f.follower_user_id = d.user_id AND f.followed_user_id = s.user_id
        WHERE d.user_id = ? AND d.kind IN ('follow', 'curated') LIMIT ${PUBLIC_BATCH}`,
      )
      .bind(account.user_id)
      .all<Dirty & { url: string | null }>();
    for (const row of rows.results) {
      const collection = row.kind === "follow" ? FOLLOW_COLLECTION : CURATED_COLLECTION;
      const record = { repo: account.did, collection, rkey: row.key };
      if (row.at === null) {
        await this.call("com.atproto.repo.deleteRecord", { body: record });
      } else {
        await this.call("com.atproto.repo.putRecord", {
          body: {
            ...record,
            record: { $type: collection, subject: row.url ?? row.key, createdAt: new Date(row.at).toISOString() },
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
        `DELETE FROM atproto_dirty WHERE user_id = ?1 AND kind || '/' || key || '/' || version IN
        (SELECT value FROM json_each(?2))
        AND EXISTS (SELECT 1 FROM atproto_accounts WHERE user_id = ?1 AND did = ?3)`,
      )
      .bind(this.account.user_id, JSON.stringify(rows.map((row) => `${row.kind}/${row.key}/${row.version}`)), this.account.did)
      .run();
  }
}

type Dirty = { kind: "saved" | "friend" | "follow" | "curated"; key: string; version: number; at: number | null };

async function deleteFromPds(pds: PdsConfig, did: string): Promise<void> {
  await xrpc(jamfulPds(pds), "com.atproto.admin.deleteAccount", { auth: adminAuth(pds), body: { did } });
}

type Leaving = { did: string; user_id: string; session_enc: string | null; curated_keys: string };

/** Takes everything Jamful put in someone's own account back out, then gives up access to it. */
async function clearOwnAccount(config: AtprotoConfig, db: D1Database, row: Leaving): Promise<void> {
  if (!config.client) throw new Error("own accounts are not set up");
  let ended = false;
  try {
    const session = await openOwnSession(
      { ...config, client: config.client },
      row.user_id,
      row.did,
      row.session_enc!,
      async (session_enc) => {
        ended = session_enc === null;
        if (session_enc) {
          await db.prepare(`UPDATE atproto_deletions SET session_enc = ? WHERE did = ?`).bind(session_enc, row.did).run();
        }
      },
    );
    const ours = new Set(JSON.parse(row.curated_keys) as string[]);
    await removeRecords(session.fetch, row.did, FOLLOW_COLLECTION, () => true);
    // Other apps keep bookmarks here too.
    if (ours.size) await removeRecords(session.fetch, row.did, CURATED_COLLECTION, (rkey) => ours.has(rkey));
    if (session.hasPrivate) {
      await xrpc(session.fetch, "com.atproto.space.deleteSpace", {
        body: { space: `at:space/${row.did}/${PRIVATE_SPACE_TYPE}/${PRIVATE_SPACE_KEY}` },
      }).catch((error) => {
        if (!(error instanceof PdsError) || error.error !== "SpaceNotFound") throw error;
      });
    }
    await session.revoke();
  } catch (error) {
    // They ended Jamful's access first, so what is left is theirs to remove.
    if (!ended) throw error;
  }
}

async function removeRecords(send: Send, repo: string, collection: string, ours: (rkey: string) => boolean) {
  const rkeys: string[] = [];
  let cursor: string | undefined;
  do {
    const page: { cursor?: string; records: { uri: string }[] } = await xrpc(send, "com.atproto.repo.listRecords", {
      params: { repo, collection, limit: "100", ...(cursor ? { cursor } : {}) },
    });
    rkeys.push(...page.records.map((record) => record.uri.split("/").pop()!).filter(ours));
    cursor = page.records.length ? page.cursor : undefined;
  } while (cursor);
  for (let i = 0; i < rkeys.length; i += PRIVATE_BATCH) {
    await xrpc(send, "com.atproto.repo.applyWrites", {
      body: {
        repo,
        writes: rkeys
          .slice(i, i + PRIVATE_BATCH)
          .map((rkey) => ({ $type: "com.atproto.repo.applyWrites#delete", collection, rkey })),
      },
    });
  }
}

async function deleteAccounts(env: Env, config: AtprotoConfig): Promise<void> {
  const db = env.JAMFUL_D1;
  const due = await db
    .prepare(`SELECT did, user_id, session_enc, curated_keys FROM atproto_deletions WHERE next_attempt_at <= ? LIMIT ${CRON_ACCOUNTS}`)
    .bind(Date.now())
    .all<Leaving>();
  for (const row of due.results) {
    const { did } = row;
    try {
      if (row.session_enc) await clearOwnAccount(config, db, row);
      else if (config.pds) await deleteFromPds(config.pds, did);
      else throw new Error("no server for accounts");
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
    // Without a server only existing accounts count, and the index in 0013 skips everyone else.
    `SELECT user_id FROM atproto_accounts WHERE next_sync_at <= ? AND lease_until < ?
    ${config.pds ? "" : "AND did IS NOT NULL"} ORDER BY next_sync_at LIMIT ${CRON_ACCOUNTS}`,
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

/** Deals with accounts just given up, once the response is sent. */
export function deleteAccountsSoon(c: { env: Env; ctx: ExecutionContext }): void {
  const config = atprotoConfig(c.env);
  if (config) c.ctx.waitUntil(deleteAccounts(c.env, config));
}

/** `GET https://<name>.<handleDomain>/.well-known/atproto-did`, how other servers check a handle. */
export async function resolveHandle(env: Env, url: URL): Promise<Response | null> {
  const domain = atprotoConfig(env)?.pds?.handleDomain;
  if (!domain || url.pathname !== "/.well-known/atproto-did" || !url.hostname.endsWith(`.${domain}`)) return null;
  const row = await env.JAMFUL_D1.prepare(`SELECT did FROM atproto_accounts WHERE handle = ? AND did IS NOT NULL`)
    .bind(url.hostname.toLowerCase())
    .first<{ did: string }>();
  return row
    ? new Response(row.did, { headers: { "Content-Type": "text/plain", "Cache-Control": "max-age=300" } })
    : new Response("Not found", { status: 404 });
}
