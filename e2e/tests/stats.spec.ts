/** Usage stats leave the browser only after a yes on the welcome screen, and never with what they may not hold. */
import { exec } from "node:child_process";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join, resolve } from "node:path";
import { promisify } from "node:util";
import { chromium, expect, test, type BrowserContext } from "@playwright/test";

const EXTENSION = resolve(__dirname, "..", "..", "apps", "extension");

type Sent = { path: string; body: any };
let sent: Sent[] = [];
let server: Server;
let context: BrowserContext;

test.describe.configure({ mode: "serial" });

/** Jamful's server, PostHog and a game, all in one. */
test.beforeAll(async () => {
  server = createServer(async (request, response) => {
    let text = "";
    for await (const chunk of request) text += chunk;
    const path = request.url!;
    if (path === "/batch/" || path === "/usage") sent.push({ path, body: JSON.parse(text) });
    const game = `http://127.0.0.1:${(server.address() as AddressInfo).port}/game`;
    const isGame = path === "/game";
    response.writeHead(200, { "Content-Type": isGame ? "text/html" : "application/json" });
    response.end(
      isGame ? "<title>Some game</title>" : path === "/random" ? JSON.stringify({ games: [{ url: game, title: "Some game", genres: [], cover: null }] }) : '{"ok":true}',
    );
  });
  await new Promise<void>((done) => server.listen(0, "127.0.0.1", done));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await promisify(exec)("bun run build:e2e", {
    cwd: EXTENSION,
    env: { ...process.env, WXT_API_BASE_URL: url, WXT_POSTHOG_KEY: "test", WXT_POSTHOG_HOST: url },
  });
});
test.afterAll(() => void server.close());
test.afterEach(() => context.close());

async function openPopup(timeZone: string) {
  sent = [];
  const extension = join(EXTENSION, ".output", "chrome-mv3-e2e");
  context = await chromium.launchPersistentContext("", {
    channel: "chromium",
    args: [`--disable-extensions-except=${extension}`, `--load-extension=${extension}`],
    env: { ...process.env, TZ: timeZone },
  });
  const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent("serviceworker"));
  const popup = await context.newPage();
  await popup.goto(new URL("/popup.html", worker.url()).href);
  return popup;
}

const events = () => sent.flatMap(({ path, body }) => (path === "/batch/" ? body.batch : []));
/** Longer than anything takes to be sent. */
const settle = () => new Promise((done) => setTimeout(done, 1500));

test("nothing is sent before an answer, and a yes names only approved games", async () => {
  const popup = await openPopup("America/New_York");
  await expect(popup.getByRole("checkbox")).toBeChecked();
  await settle();
  expect(sent).toEqual([]);

  await popup.getByRole("button", { name: "Start playing" }).click();
  await popup.getByRole("button", { name: "Random game" }).click();
  await expect.poll(() => events().map((e) => e.event)).toContain("random_pressed");
  expect(events()[0].event).toBe("started");
  for (const { event, distinct_id, properties } of events()) {
    expect(distinct_id).toBe(events()[0].distinct_id);
    expect(properties).toMatchObject({ $process_person_profile: false, account: "none" });
    if (event === "random_pressed") expect(properties.game).toMatch(/\/game$/);
    else expect(properties.game).toBeUndefined();
  }

  // Switched off again: the id goes, and nothing more is sent.
  await popup.bringToFront();
  await popup.getByRole("button", { name: "Menu" }).click();
  await popup.getByRole("menuitem", { name: "Settings" }).click();
  await popup.getByRole("switch", { name: "Share usage stats" }).click();
  await expect.poll(() => popup.evaluate(() => (globalThis as any).chrome.storage.local.get("stats"))).toEqual({});
  await settle();
  const before = sent.length;
  await popup.getByRole("button", { name: "Back" }).click();
  await popup.getByRole("button", { name: "Random game" }).click();
  await settle();
  expect(sent).toHaveLength(before);
});

test("in Europe the box starts unticked, and leaving it so sends nothing", async () => {
  const popup = await openPopup("Europe/Paris");
  await expect(popup.getByRole("checkbox")).not.toBeChecked();
  await popup.getByRole("button", { name: "Start playing" }).click();
  await popup.getByRole("button", { name: "Random game" }).click();
  await settle();
  expect(sent).toEqual([]);
  await popup.reload();
  await expect(popup.getByRole("button", { name: "Random game" })).toBeVisible();
  await expect(popup.getByRole("button", { name: "Start playing" })).toHaveCount(0);
});
