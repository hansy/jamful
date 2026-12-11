import { MAX_USAGE_REPORTS_PER_HOUR, USAGE_MAX_GAMES } from "@jamful/shared";
import { describe, expect, it } from "vitest";
import { pruneUsage } from "../src/usage";
import { api, env, freshIp, newUser } from "./helpers";

const DAY_MS = 24 * 60 * 60 * 1000;

/** UTC `YYYY-MM-DD` for `n` days before today. Tests share one database, so each uses its own day. */
function daysAgo(n: number): string {
  return new Date(Date.now() - n * DAY_MS).toISOString().slice(0, 10);
}

function report(day: string, games: unknown[] = [], extra: Record<string, unknown> = {}) {
  return {
    day,
    first_this_week: true,
    first_this_month: false,
    library: "3-9",
    tracked: "1-2",
    browser: "firefox",
    version: "1.4.0",
    games,
    ...extra,
  };
}

function play(overrides: Record<string, unknown> = {}) {
  return {
    time: "15-30",
    sessions: 2,
    first_ever: false,
    first_this_week: true,
    first_this_month: true,
    played_last_week: true,
    ...overrides,
  };
}

async function send(body: unknown, options: { token?: string; ip?: string } = {}) {
  return api("POST", "/v2/usage", { body, ...options });
}

async function gameRows(day: string) {
  return (
    await env.JAMFUL_D1.prepare("SELECT * FROM usage_game_daily WHERE day = ? ORDER BY game_key").bind(day).all<Record<string, unknown>>()
  ).results;
}

async function installRow(day: string) {
  return env.JAMFUL_D1.prepare("SELECT * FROM usage_install_daily WHERE day = ?").bind(day).first<Record<string, unknown>>();
}

async function dimRows(day: string) {
  return (
    await env.JAMFUL_D1.prepare("SELECT dim, value, count FROM usage_dim_daily WHERE day = ? ORDER BY dim, value").bind(day).all()
  ).results;
}

async function storedFor(day: string) {
  return { games: await gameRows(day), install: await installRow(day), dims: await dimRows(day) };
}

const EMPTY = { games: [], install: null, dims: [] };

describe("POST /v2/usage", () => {
  it("adds a valid report to the game, install and dimension counters", async () => {
    const day = daysAgo(3);
    const res = await send(
      report(day, [
        { url: "https://example.com/Games/Snake/?ref=x#top", play: play({ first_ever: true }), liked: true },
        { url: "https://other.example.org/puzzle", unliked: true },
      ]),
    );
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ ok: true });

    expect(await gameRows(day)).toEqual([
      {
        day,
        game_key: "https://example.com/Games/Snake",
        registry_game_id: null,
        players: 1,
        new_players: 1,
        weekly_players: 1,
        monthly_players: 1,
        returning_players: 1,
        sessions: 2,
        time_0_5: 0,
        time_5_15: 0,
        time_15_30: 1,
        time_30_60: 0,
        time_60_120: 0,
        time_120_plus: 0,
        likes_added: 1,
        likes_removed: 0,
      },
      {
        day,
        game_key: "https://other.example.org/puzzle",
        registry_game_id: null,
        players: 0,
        new_players: 0,
        weekly_players: 0,
        monthly_players: 0,
        returning_players: 0,
        sessions: 0,
        time_0_5: 0,
        time_5_15: 0,
        time_15_30: 0,
        time_30_60: 0,
        time_60_120: 0,
        time_120_plus: 0,
        likes_added: 0,
        likes_removed: 1,
      },
    ]);
    expect(await installRow(day)).toEqual({ day, installs: 1, weekly_installs: 1, monthly_installs: 0, playing_installs: 1 });
    expect(await dimRows(day)).toEqual([
      { dim: "browser", value: "firefox", count: 1 },
      { dim: "library", value: "3-9", count: 1 },
      { dim: "tracked", value: "1-2", count: 1 },
      { dim: "version", value: "1.4.0", count: 1 },
    ]);
  });

  it("adds up two reports for the same day", async () => {
    const day = daysAgo(4);
    const url = "https://example.com/two";
    expect((await send(report(day, [{ url, play: play({ time: "0-5", sessions: 1 }) }]))).status).toBe(200);
    expect(
      (
        await send(
          report(day, [{ url, play: play({ time: "120+", sessions: 3, first_this_week: false, first_this_month: false }) }], {
            first_this_week: false,
            first_this_month: true,
            browser: "chrome",
          }),
        )
      ).status,
    ).toBe(200);

    expect(await gameRows(day)).toEqual([
      expect.objectContaining({
        game_key: url,
        players: 2,
        weekly_players: 1,
        monthly_players: 1,
        returning_players: 1,
        sessions: 4,
        time_0_5: 1,
        time_120_plus: 1,
      }),
    ]);
    expect(await installRow(day)).toEqual({ day, installs: 2, weekly_installs: 1, monthly_installs: 1, playing_installs: 2 });
    expect(await dimRows(day)).toEqual([
      { dim: "browser", value: "chrome", count: 1 },
      { dim: "browser", value: "firefox", count: 1 },
      { dim: "library", value: "3-9", count: 2 },
      { dim: "tracked", value: "1-2", count: 2 },
      { dim: "version", value: "1.4.0", count: 2 },
    ]);
  });

  it("applies a full report of USAGE_MAX_GAMES games", async () => {
    const day = daysAgo(10);
    const games = Array.from({ length: USAGE_MAX_GAMES }, (_, i) => ({ url: `https://example.com/many/${i}`, play: play() }));
    expect((await send(report(day, games))).status).toBe(200);
    const rows = await gameRows(day);
    expect(rows).toHaveLength(USAGE_MAX_GAMES);
    expect(rows.every((row) => row.players === 1 && row.sessions === 2)).toBe(true);
  });

  it("maps a registry URL to registry:<id> and counts duplicate entries for one game once", async () => {
    const day = daysAgo(5);
    const res = await send(
      report(day, [
        { url: "https://beatbackgame.com/level/3", play: play() },
        { url: "https://beatbackgame.com", liked: true },
      ]),
    );
    expect(res.status).toBe(200);
    expect(await gameRows(day)).toEqual([
      expect.objectContaining({ game_key: "registry:beatbackgame.com", registry_game_id: "beatbackgame.com", players: 1, likes_added: 0 }),
    ]);
  });

  it("drops private and local URLs and empty entries but counts the rest of the report", async () => {
    const day = daysAgo(6);
    const dropped = [
      "http://localhost:5173/game",
      "https://localhost/game",
      "https://127.0.0.1/game",
      "https://0x7f.1/game",
      "https://[::1]/game",
      "https://192.168.1.20/game",
      "https://intranet/game",
      "https://nas.local/game",
      "https://router.home.arpa/game",
      "https://dev.test/game",
      "https://jira.corp.internal/game",
      "https://site.onion/game",
      "ftp://example.com/game",
      "not a url",
    ];
    const res = await send(
      report(day, [
        ...dropped.map((url) => ({ url, play: play() })),
        { url: "https://example.com/no-activity", liked: false },
        { url: "https://example.com/public", play: play() },
      ]),
    );
    expect(res.status).toBe(200);
    expect((await gameRows(day)).map((row) => row.game_key)).toEqual(["https://example.com/public"]);
    expect(await installRow(day)).toMatchObject({ installs: 1, playing_installs: 1 });
  });

  it("rejects today, a too-old day and malformed bodies, and stores nothing", async () => {
    const today = daysAgo(0);
    const tooOld = daysAgo(36);
    const day = daysAgo(7);
    const game = { url: "https://example.com/rejected", play: play() };
    const bad: unknown[] = [
      report(today, [game]),
      report(tooOld, [game]),
      report("2026-02-30", [game]),
      report(day.replace(/-/g, "/"), [game]),
      report(day, [game], { browser: "netscape" }),
      report(day, [game], { library: "5" }),
      report(day, [game], { version: "1.4.0-beta" }),
      report(day, [game], { first_this_week: "yes" }),
      report(day, [{ url: "https://example.com/rejected", play: play({ sessions: 51 }) }]),
      report(day, [{ url: "https://example.com/rejected", play: play({ sessions: 1.5 }) }]),
      report(day, [{ url: "https://example.com/rejected", play: play({ time: "2h" }) }]),
      report(day, [{ url: 42, liked: true }]),
      report(day, Array.from({ length: 101 }, (_, i) => ({ url: `https://example.com/g${i}`, liked: true }))),
      report(day, "nope" as unknown as unknown[]),
      [report(day, [game])],
    ];
    for (const body of bad) {
      const res = await send(body);
      expect(res.status, JSON.stringify(body).slice(0, 120)).toBe(400);
      expect(res.body.error).toBe("invalid_request");
    }
    const notJson = await api("POST", "/v2/usage", { headers: { "Content-Type": "text/plain" } });
    expect(notJson.status).toBe(400);

    for (const d of [today, tooOld, day]) expect(await storedFor(d)).toEqual(EMPTY);
    expect((await env.JAMFUL_D1.prepare("SELECT COUNT(*) AS n FROM usage_game_daily WHERE game_key LIKE '%rejected%'").first())!.n).toBe(0);
  });

  it("ignores a user token: nothing stored references the user", async () => {
    const user = await newUser();
    const day = daysAgo(8);
    const res = await send(report(day, [{ url: "https://example.com/signed-in", play: play() }]), { token: user.token });
    expect(res.status).toBe(200);
    const stored = await storedFor(day);
    expect(stored.install).toMatchObject({ installs: 1 });
    const everything = JSON.stringify([
      (await env.JAMFUL_D1.prepare("SELECT * FROM usage_game_daily").all()).results,
      (await env.JAMFUL_D1.prepare("SELECT * FROM usage_install_daily").all()).results,
      (await env.JAMFUL_D1.prepare("SELECT * FROM usage_dim_daily").all()).results,
    ]);
    expect(everything).not.toContain(user.id);
    expect(everything).not.toContain(user.me.username);
    // The token is never looked at: an invalid one is accepted just the same.
    expect((await send(report(day), { token: "not-a-real-token" })).status).toBe(200);
  });

  it("rate limits per IP at MAX_USAGE_REPORTS_PER_HOUR", async () => {
    const day = daysAgo(9);
    const ip = freshIp();
    for (let i = 0; i < MAX_USAGE_REPORTS_PER_HOUR; i += 1) {
      expect((await send(report(day), { ip })).status).toBe(200);
    }
    const limited = await send(report(day), { ip });
    expect(limited.status).toBe(429);
    expect(limited.body.error).toBe("rate_limited");
    expect(await installRow(day)).toMatchObject({ installs: MAX_USAGE_REPORTS_PER_HOUR });
    expect((await send(report(day), { ip: freshIp() })).status).toBe(200);
  });

  it("prunes old unpopular non-registry rows and keeps registry and popular ones", async () => {
    const insert = (day: string, gameKey: string, registryGameId: string | null, monthlyPlayers: number) =>
      env.JAMFUL_D1.prepare(
        "INSERT INTO usage_game_daily (day, game_key, registry_game_id, players, monthly_players) VALUES (?, ?, ?, 1, ?)",
      )
        .bind(day, gameKey, registryGameId, monthlyPlayers)
        .run();
    const old = daysAgo(50);
    const oldSameMonth = `${old.slice(0, 7)}-01`;
    await insert(old, "https://private.example.com/page", null, 4);
    await insert(old, "registry:beatbackgame.com", "beatbackgame.com", 1);
    // 3 + 2 monthly players in one calendar month: popular, kept for good.
    await insert(old, "https://popular.example.com/game", null, 3);
    if (oldSameMonth !== old) await insert(oldSameMonth, "https://popular.example.com/game", null, 2);
    else await env.JAMFUL_D1.prepare("UPDATE usage_game_daily SET monthly_players = 5 WHERE game_key = 'https://popular.example.com/game'").run();
    await insert(daysAgo(20), "https://recent.example.com/game", null, 1);

    await pruneUsage(env.JAMFUL_D1);

    const keys = (await env.JAMFUL_D1.prepare("SELECT DISTINCT game_key FROM usage_game_daily").all<{ game_key: string }>()).results.map(
      (row) => row.game_key,
    );
    expect(keys).not.toContain("https://private.example.com/page");
    expect(keys).toEqual(
      expect.arrayContaining(["registry:beatbackgame.com", "https://popular.example.com/game", "https://recent.example.com/game"]),
    );
  });
});
