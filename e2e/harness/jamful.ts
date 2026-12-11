/**
 * Helpers shared by the specs: one persistent Chromium profile per simulated user,
 * with the E2E build of the extension loaded, plus direct API and proxy helpers.
 */
import { rmSync } from "node:fs";
import { join } from "node:path";
import { chromium, expect, type BrowserContext, type Page, type Worker } from "@playwright/test";
import {
  API_BASE,
  ARTIFACTS_DIR,
  E2E_EXTENSION_BUILD,
  EXTENSION_ID,
  GAME_ORIGIN,
  PORTS,
  PROFILES_DIR,
  WORKER_DIRECT,
} from "./config";

export type ApiResult<T = any> = { status: number; body: T; headers: Headers; text: string };

/* ------------------------------ API helpers ------------------------------ */

export async function api<T = any>(
  path: string,
  opts: { method?: string; token?: string | null; body?: unknown; base?: string; headers?: Record<string, string> } = {},
): Promise<ApiResult<T>> {
  const headers: Record<string, string> = { ...(opts.headers ?? {}) };
  if (opts.token) headers.Authorization = `Bearer ${opts.token}`;
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  const res = await fetch((opts.base ?? WORKER_DIRECT) + path, {
    method: opts.method ?? (opts.body !== undefined ? "POST" : "GET"),
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const text = await res.text();
  let body: any = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = text;
  }
  return { status: res.status, body, headers: res.headers, text };
}

export type ApiUser = { token: string; id: string; username: string };

export async function newApiUser(base = WORKER_DIRECT): Promise<ApiUser> {
  const r = await api("/v2/auth/anonymous", { method: "POST", base });
  expect(r.status, r.text).toBe(200);
  return { token: r.body.access_token, id: r.body.user.id, username: r.body.user.username };
}

export async function outboxCode(email: string, base = WORKER_DIRECT): Promise<string | null> {
  const r = await api(`/v2/dev/outbox?email=${encodeURIComponent(email)}`, { base });
  return r.status === 200 ? r.body.code : null;
}

/** Verify `email` for an API user and claim `username` (if given). */
export async function verifyAndClaim(user: ApiUser, email: string, username?: string): Promise<void> {
  let r = await api("/v2/me/email/start", { token: user.token, body: { email } });
  expect(r.status, r.text).toBe(200);
  const code = await outboxCode(email);
  r = await api("/v2/me/email/verify", { token: user.token, body: { email, code } });
  expect(r.status, r.text).toBe(200);
  if (username) {
    r = await api("/v2/me/username", { method: "PUT", token: user.token, body: { username } });
    expect(r.status, r.text).toBe(200);
    user.username = r.body.username;
  }
}

export function uniq(prefix = "u"): string {
  return `${prefix}${Date.now().toString(36).slice(-5)}${Math.floor(Math.random() * 1e4)}`.slice(0, 20);
}

export function uniqEmail(tag = "qa"): string {
  return `${tag}.${Date.now()}.${Math.floor(Math.random() * 1e6)}@example.test`;
}

/* ------------------------------ proxy helpers ------------------------------ */

export type ProxyEntry = {
  seq: number;
  at: number;
  method: string;
  path: string;
  origin: string | null;
  auth: string | null;
  body: string | null;
  status: number | null;
};

export async function proxySeq(): Promise<number> {
  const r = await fetch(`${API_BASE}/__e2e/log?since=999999999`);
  return ((await r.json()) as { seq: number }).seq;
}

export async function proxyLog(since: number): Promise<ProxyEntry[]> {
  const r = await fetch(`${API_BASE}/__e2e/log?since=${since}`);
  return ((await r.json()) as { entries: ProxyEntry[] }).entries;
}

export async function setProxyMode(mode: "pass" | "down" | "error500" | "ratelimit"): Promise<void> {
  await fetch(`${API_BASE}/__e2e/mode`, { method: "POST", body: JSON.stringify({ mode }) });
}

/* ------------------------------ browser users ------------------------------ */

let profileCounter = 0;

export class JamUser {
  readonly apiRequests: string[] = [];
  readonly consoleErrors: string[] = [];

  private constructor(
    readonly name: string,
    readonly ctx: BrowserContext,
    readonly profileDir: string,
  ) {}

  static async launch(name: string, opts: { website?: boolean } = {}): Promise<JamUser> {
    const profileDir = join(PROFILES_DIR, `${name}-${process.pid}-${++profileCounter}-${Date.now()}`);
    const ctx = await chromium.launchPersistentContext(profileDir, {
      channel: "chromium",
      headless: process.env.E2E_HEADED !== "1",
      viewport: { width: 380, height: 600 },
      ignoreHTTPSErrors: true,
      acceptDownloads: true,
      args: [
        `--disable-extensions-except=${E2E_EXTENSION_BUILD}`,
        `--load-extension=${E2E_EXTENSION_BUILD}`,
        // Serve the website on its real dev origin (externally_connectable matches it).
        `--host-resolver-rules=MAP jamful.localhost 127.0.0.1:${PORTS.siteTls}`,
        "--disk-cache-size=1",
        "--no-first-run",
      ],
    });
    const user = new JamUser(name, ctx, profileDir);
    ctx.on("request", (req) => {
      if (req.url().startsWith(API_BASE)) user.apiRequests.push(`${req.method()} ${req.url()}`);
    });
    ctx.on("weberror", (err) => user.consoleErrors.push(`pageerror: ${err.error().message}`));
    await user.sw();
    return user;
  }

  /** The extension's service worker (waits for it after a restart). */
  async sw(): Promise<Worker> {
    // After a restart Playwright can keep a stale handle around; the newest one is last.
    const find = () =>
      this.ctx
        .serviceWorkers()
        .filter((w) => w.url().startsWith(`chrome-extension://${EXTENSION_ID}/`))
        .at(-1);
    const existing = find();
    if (existing) return existing;
    return this.ctx.waitForEvent("serviceworker", {
      predicate: (w) => w.url().startsWith(`chrome-extension://${EXTENSION_ID}/`),
      timeout: 20_000,
    });
  }

  async tabIdFor(page: Page): Promise<number> {
    const url = page.url();
    const sw = await this.sw();
    const id = await sw.evaluate(async (u) => {
      const tabs = await chrome.tabs.query({});
      return tabs.find((t: any) => t.url === u)?.id ?? null;
    }, url);
    if (id == null) throw new Error(`no tab for ${url}`);
    return id;
  }

  async openGame(slug: string, suffix = "", origin = GAME_ORIGIN): Promise<{ page: Page; tabId: number; url: string }> {
    const page = await this.ctx.newPage();
    const url = `${origin}/games/${slug}${suffix}`;
    await page.goto(url);
    await page.waitForLoadState("load");
    return { page, tabId: await this.tabIdFor(page), url };
  }

  async openPopup(tabId?: number): Promise<Page> {
    const page = await this.ctx.newPage();
    page.on("console", (m) => {
      if (m.type() === "error") this.consoleErrors.push(`popup console: ${m.text()}`);
    });
    await page.setViewportSize({ width: 380, height: 600 });
    await page.goto(`chrome-extension://${EXTENSION_ID}/popup.html${tabId != null ? `?e2eTabId=${tabId}` : ""}`);
    await expect(page.getByTestId("popup-root")).toBeVisible();
    return page;
  }

  /**
   * Opens popup.html in its own unfocused popup window, so the game tab stays the active tab
   * of the last-focused window (closest to the real toolbar popup, which never steals the tab).
   */
  async openPopupWindow(tabId?: number): Promise<Page> {
    const sw = await this.sw();
    const url = `chrome-extension://${EXTENSION_ID}/popup.html${tabId != null ? `?e2eTabId=${tabId}` : ""}`;
    const pagePromise = this.ctx.waitForEvent("page", { predicate: (p) => p.url().startsWith(url.split("?")[0]!) });
    await sw.evaluate(
      (u) => chrome.windows.create({ url: u, focused: false, type: "popup", width: 380, height: 600 }),
      url,
    );
    const page = await pagePromise;
    page.on("console", (m) => {
      if (m.type() === "error") this.consoleErrors.push(`popup console: ${m.text()}`);
    });
    await expect(page.getByTestId("popup-root")).toBeVisible();
    return page;
  }

  async openLibrary(width = 1280, height = 900): Promise<Page> {
    const page = await this.ctx.newPage();
    page.on("console", (m) => {
      if (m.type() === "error") this.consoleErrors.push(`library console: ${m.text()}`);
    });
    await page.setViewportSize({ width, height });
    await page.goto(`chrome-extension://${EXTENSION_ID}/library.html`);
    await expect(page.getByTestId("library-root")).toBeVisible();
    return page;
  }

  async storage<T = any>(key: string): Promise<T> {
    const sw = await this.sw();
    return sw.evaluate(async (k) => (await chrome.storage.local.get(k))[k], key) as Promise<T>;
  }

  async setStorage(values: Record<string, unknown>): Promise<void> {
    const sw = await this.sw();
    await sw.evaluate(async (v) => chrome.storage.local.set(v), values);
  }

  async token(): Promise<string | null> {
    return (await this.storage<string | undefined>("accessToken")) ?? null;
  }

  async likes(): Promise<any[]> {
    const l = await this.storage<{ items: Record<string, any> } | undefined>("likes");
    return l ? Object.values(l.items) : [];
  }

  /** Likes a game through the popup's E2E mode; returns the open game page and tab id. */
  async likeGame(slug: string, suffix = ""): Promise<{ page: Page; tabId: number; url: string }> {
    const game = await this.openGame(slug, suffix);
    const popup = await this.openPopup(game.tabId);
    await popup.getByTestId("like-button").click();
    await expect(popup.getByTestId("liked-state")).toBeVisible();
    await popup.close();
    await game.page.bringToFront();
    return game;
  }

  /** "Get started" from the Friends view; returns the account's username. */
  async getStarted(popup?: Page): Promise<string> {
    const p = popup ?? (await this.openPopup());
    await p.getByTestId("nav-friends").click();
    await p.getByTestId("get-started-button").click();
    await expect(p.getByTestId("friends-view")).toBeVisible({ timeout: 15_000 });
    const name = (await p.getByTestId("my-username").textContent())!.trim();
    if (!popup) await p.close();
    return name;
  }

  async screenshot(page: Page, file: string, fullPage = true): Promise<string> {
    const path = join(ARTIFACTS_DIR, file);
    await page.screenshot({ path, fullPage });
    return path;
  }

  async close(): Promise<void> {
    await this.ctx.close().catch(() => undefined);
    rmSync(this.profileDir, { recursive: true, force: true });
  }
}

export async function pollUntil<T>(
  fn: () => Promise<T>,
  ok: (v: T) => boolean,
  { timeout = 20_000, interval = 500, message = "condition" } = {},
): Promise<T> {
  const deadline = Date.now() + timeout;
  let last: T = await fn();
  while (!ok(last)) {
    if (Date.now() > deadline) throw new Error(`timed out waiting for ${message}; last value: ${JSON.stringify(last)}`);
    await new Promise((r) => setTimeout(r, interval));
    last = await fn();
  }
  return last;
}
