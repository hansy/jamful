import {
  SQUAD_DROP_MS,
  SQUAD_INVITE_TTL_MS,
  SQUAD_MAX,
  SQUAD_SILENT_MS,
  type SquadState,
} from "@jamful/shared";
import { beforeAll, describe, expect, it, vi } from "vitest";
import { api, approveGames, befriend, env, anonymousUser, newUser, type TestUser } from "./helpers";

const GAME = { url: "https://example.com/start", title: "Start" };
const db = () => env.JAMFUL_D1;
let approved: string[];
beforeAll(async () => {
  approved = await approveGames(60);
  await db().prepare("INSERT INTO games (url, title, status, shuffle) VALUES (?, ?, 'approved', 999999999)").bind(GAME.url, GAME.title).run();
});

/** A host and `n` people who are each their friend. */
async function group(n: number): Promise<[TestUser, ...TestUser[]]> {
  const host = await newUser();
  const others: TestUser[] = [];
  for (let i = 0; i < n; i += 1) {
    const user = await newUser();
    await befriend(host, user);
    others.push(user);
  }
  return [host, ...others];
}

const post = (user: TestUser, path: string, body: unknown = {}) =>
  api<SquadState>("POST", `/v2/squad/${path}`, { token: user.token, body });
const invite = (from: TestUser, to: TestUser, url = GAME.url) => post(from, "invite", { user_id: to.id, url });
const join = (user: TestUser, squadId: string) => post(user, "join", { squad_id: squadId });
const decline = (user: TestUser, squadId: string) => post(user, "decline", { squad_id: squadId });
/** Presses Ready looking at the squad as it is now, or as it was at `moves`. */
const ready = async (user: TestUser, value = true, moves?: number) => {
  const seen = moves ?? (await post(user, "sync", { present: true })).body.squad?.moves ?? 0;
  return post(user, "ready", { ready: value, moves: seen });
};
const sync = async (user: TestUser, present = true) => (await post(user, "sync", { present })).body;
const ids = (state: SquadState) => state.squad?.members.map((m) => m.user.id);

/** The host's squad, with everyone else in it. */
async function squadOf(n: number) {
  const people = await group(n - 1);
  const [host, ...others] = people;
  let id = "";
  for (const other of others) {
    id = (await invite(host, other)).body.squad!.id;
    expect((await join(other, id)).status).toBe(200);
  }
  return { id, people };
}

/** Moves a member's clocks back. */
async function age(user: TestUser, column: "seen_at" | "away_since", ms: number) {
  await db().prepare(`UPDATE squad_members SET ${column} = ? WHERE user_id = ?`).bind(Date.now() - ms, user.id).run();
}

const count = async (table: string, squadId: string) =>
  (await db().prepare(`SELECT COUNT(*) AS n FROM ${table} WHERE ${table === "squads" ? "id" : "squad_id"} = ?`)
    .bind(squadId)
    .first<number>("n"))!;

describe("getting together", () => {
  it("starts with an invite and fills when it is accepted", async () => {
    const [a, b] = await group(1);
    expect(await sync(a)).toEqual({ squad: null, invite: null });
    const sent = await invite(a, b!, "https://Example.com/start/?q=1");
    expect(sent.status).toBe(200);
    expect(sent.body.squad).toMatchObject({ game: GAME, moves: 0, members: [{ user: { id: a.id }, ready: false, away: false }] });
    expect(sent.body.squad!.invited.map((u) => u.id)).toEqual([b!.id]);
    const squadId = sent.body.squad!.id;

    const asked = await sync(b!);
    expect(asked).toMatchObject({ squad: null, invite: { squad_id: squadId, from: { id: a.id }, game: GAME } });
    expect(asked.invite!.members.map((u) => u.id)).toEqual([a.id]);

    const joined = await join(b!, squadId);
    expect(ids(joined.body)).toEqual([a.id, b!.id]);
    expect(joined.body).toMatchObject({ invite: null, squad: { invited: [] } });
  });

  it("is for signed-up friends only", async () => {
    const [a] = await group(0);
    const stranger = await newUser();
    expect((await invite(a, stranger)).body.error).toBe("not_friends");
    expect((await invite(a, a)).body.error).toBe("not_friends");
    const anon = await anonymousUser();
    for (const path of ["sync", "invite", "join", "decline", "ready", "leave"]) {
      expect((await post(anon, path, {})).body.error, path).toBe("unauthorized");
      expect((await api("POST", `/v2/squad/${path}`, { body: {} })).status, path).toBe(401);
    }
  });

  it("keeps the game it has, and takes one when it has none", async () => {
    const [a, b, c, d] = await group(3);
    expect((await invite(a, b!, undefined)).body.squad!.game).toEqual(GAME);
    expect((await post(a, "leave")).body.squad).toBeNull();
    expect((await post(a, "invite", { user_id: b!.id })).body.squad!.game).toBeNull();
    expect((await invite(a, c!)).body.squad!.game).toEqual(GAME);
    expect((await invite(a, d!, approved[0])).body.squad!.game).toEqual(GAME);
    expect((await invite(a, d!, "nope")).status).toBe(400);
  });

  it("only ever has a game Jamful approved", async () => {
    const [a, b] = await group(1);
    await db().prepare("INSERT INTO games (url, title, shuffle) VALUES ('https://example.com/waiting', 'Waiting', 1)").run();
    for (const url of ["https://phish.example.com", "https://example.com/starter", "https://example.com", "https://example.com/waiting"]) {
      expect((await invite(a, b!, url)).body.squad!.game, url).toBeNull();
    }
    expect((await invite(a, b!, "https://example.com/start/level/2")).body.squad!.game).toEqual(GAME);  });

  it("holds five, members and invitations together", async () => {
    const [a, ...others] = await group(SQUAD_MAX + 1);
    let squadId = "";
    for (const user of others.slice(0, SQUAD_MAX - 1)) squadId = (await invite(a, user)).body.squad!.id;
    expect((await invite(a, others[SQUAD_MAX - 1]!)).body.error).toBe("squad_full");
    // Asking again renews.
    await db().prepare("UPDATE squad_invites SET created_at = created_at - 1000 WHERE user_id = ?").bind(others[0]!.id).run();
    const before = await db().prepare("SELECT created_at FROM squad_invites WHERE user_id = ?").bind(others[0]!.id).first<number>("created_at");
    expect((await invite(a, others[0]!)).status).toBe(200);
    const after = await db().prepare("SELECT created_at FROM squad_invites WHERE user_id = ?").bind(others[0]!.id).first<number>("created_at");
    expect(after).toBeGreaterThan(before!);
    await join(others[0]!, squadId);
    expect((await invite(a, others[0]!)).status).toBe(200);
    expect(await count("squad_invites", squadId)).toBe(SQUAD_MAX - 2);
  });

  it("can't be overfilled by invites or joins sent at once", async () => {
    const [a, ...others] = await group(SQUAD_MAX + 2);
    const sent = await Promise.all(others.map((user) => invite(a, user)));
    expect(sent.filter((r) => r.status === 200)).toHaveLength(SQUAD_MAX - 1);
    expect(sent.filter((r) => r.body.error === "squad_full")).toHaveLength(others.length - SQUAD_MAX + 1);
    const squadId = sent.find((r) => r.status === 200)!.body.squad!.id;
    expect(await count("squads", squadId)).toBe(1);
    expect((await db().prepare("SELECT COUNT(*) AS n FROM squad_members WHERE user_id = ?").bind(a.id).first<number>("n"))).toBe(1);

    const joins = await Promise.all(others.map((user) => join(user, squadId)));
    expect(joins.filter((r) => r.status === 200)).toHaveLength(SQUAD_MAX - 1);
    expect(joins.filter((r) => r.body.error === "not_found")).toHaveLength(others.length - SQUAD_MAX + 1);
    expect(await count("squad_members", squadId)).toBe(SQUAD_MAX);
  });

  it("leaves the old squad on joining another", async () => {
    const { id, people } = await squadOf(3);
    const [a, b, c] = people;
    const d = await newUser();
    await befriend(d, b!);
    const other = (await invite(d, b!)).body.squad!.id;
    // Not shown while you have company.
    expect((await sync(b!)).invite).toBeNull();
    await ready(c!);
    expect(ids((await join(b!, other)).body)).toEqual([d.id, b!.id]);
    const left = await sync(a);
    expect(ids(left)).toEqual([a.id, c!.id]);
    expect(left.squad!.members.map((m) => m.ready)).toEqual([false, true]);
    expect(await count("squad_members", id)).toBe(2);
  });

  it("brings two who join each other at once together", async () => {
    for (let round = 0; round < 8; round += 1) {
      const [a, b] = await group(1);
      const [mine, theirs] = [(await invite(a, b!)).body.squad!.id, (await invite(b!, a)).body.squad!.id];
      const answers = await Promise.all([join(a, theirs), join(b!, mine)]);
      expect(answers.map((answer) => answer.status)).toEqual([200, 200]);
      expect(ids(await sync(a))?.sort()).toEqual([a.id, b!.id].sort());
      expect(ids(await sync(b!))?.sort()).toEqual([a.id, b!.id].sort());
    }
  });

  it("declines, and answers for an invite that is gone", async () => {
    const [a, b] = await group(1);
    const squadId = (await invite(a, b!)).body.squad!.id;
    expect((await decline(b!, squadId)).body).toEqual({ squad: null, invite: null });
    // Nobody left to wait for.
    expect(await sync(a)).toEqual({ squad: null, invite: null });
    expect((await decline(b!, squadId)).status).toBe(200);
    expect((await join(b!, squadId)).body.error).toBe("not_found");
  });

  it("forgets invites after a while", async () => {
    const [a, b] = await group(1);
    const squadId = (await invite(a, b!)).body.squad!.id;
    await db().prepare("UPDATE squad_invites SET created_at = ?").bind(Date.now() - SQUAD_INVITE_TTL_MS).run();
    expect((await sync(b!)).invite).toBeNull();
    expect((await join(b!, squadId)).body.error).toBe("not_found");
    expect(await sync(a)).toEqual({ squad: null, invite: null });
    expect(await count("squads", squadId)).toBe(0);
  });

  it("does not offer a squad whose people are all gone", async () => {
    const [a, b] = await group(1);
    const squadId = (await invite(a, b!)).body.squad!.id;
    await age(a, "seen_at", SQUAD_DROP_MS + 1000);
    expect((await sync(b!)).invite).toBeNull();
    expect(await count("squads", squadId)).toBe(0);
  });
});

describe("moving on", () => {
  it("moves when everyone is ready, and ready can be taken back", async () => {
    const { people } = await squadOf(3);
    const [a, b, c] = people;
    await ready(a);
    await ready(b!);
    expect((await ready(b!, false)).body.squad!.members.map((m) => m.ready)).toEqual([true, false, false]);
    await ready(b!);
    await sync(c!, false);
    const moved = (await ready(c!)).body.squad!;
    expect(moved.moves).toBe(1);
    expect(moved.members.map((m) => [m.ready, m.away])).toEqual([[false, false], [false, false], [false, false]]);
    // A press from before the move doesn't count for the new game.
    expect((await ready(a, true, moved.moves - 1)).body.squad!.members[0]!.ready).toBe(false);
    expect(moved.game!.url).not.toBe(GAME.url);
    expect(approved).toContain(moved.game!.url);
    expect((await sync(a)).squad!.game).toEqual(moved.game);
    expect((await ready(await newUser())).body.error).toBe("not_in_squad");
  });

  it("moves once when readies arrive together", async () => {
    const { people } = await squadOf(SQUAD_MAX);
    for (let round = 1; round <= 3; round += 1) {
      const answers = await Promise.all(people.map((user) => ready(user)));
      expect(answers.every((r) => r.status === 200)).toBe(true);
      const state = await sync(people[0]);
      expect(state.squad!.moves).toBe(round);
      expect(state.squad!.members.every((m) => !m.ready)).toBe(true);
    }
  });

  it("moves straight away for someone waiting alone", async () => {
    const [a, b] = await group(1);
    await invite(a, b!);
    const moved = (await ready(a)).body.squad!;
    expect(moved.moves).toBe(1);
    expect(moved.invited).toHaveLength(1);
  });

  it("skips the current game and the last fifty", async () => {
    const [a, b] = await group(1);
    const squadId = (await invite(a, b!, approved[0])).body.squad!.id;
    const stored = () => db().prepare("SELECT history FROM squads WHERE id = ?").bind(squadId).first<string>("history");
    await db().prepare("UPDATE squads SET history = ? WHERE id = ?").bind(JSON.stringify(approved.slice(1, 50)), squadId).run();
    // Always the first game that may be picked.
    const random = vi.spyOn(Math, "random").mockReturnValue(0);
    try {
      expect((await ready(a)).body.squad!.game!.url).toBe(approved[50]);
      expect(JSON.parse((await stored())!)).toEqual([...approved.slice(1, 50), approved[0]]);
      // The oldest has dropped out of the fifty, so it may come round again.
      expect((await ready(a)).body.squad!.game!.url).toBe(approved[1]);
    } finally {
      random.mockRestore();
    }
  });
});

describe("away", () => {
  it("shows people who closed the game or went quiet, and waits for them", async () => {
    const { people } = await squadOf(3);
    const [a, b, c] = people;
    await sync(b!, false);
    await age(c!, "seen_at", SQUAD_SILENT_MS + 1000);
    const state = await sync(a);
    expect(state.squad!.members.map((m) => m.away)).toEqual([false, true, true]);
    await ready(a);
    expect((await sync(a)).squad!.moves).toBe(0);
    expect((await sync(b!)).squad!.members.map((m) => m.away)).toEqual([false, false, true]);
  });

  it("drops them after three minutes, and the rest move if they were all ready", async () => {
    for (const column of ["away_since", "seen_at"] as const) {
      const { people } = await squadOf(3);
      const [a, b, c] = people;
      await ready(a);
      await ready(b!);
      await age(c!, column, SQUAD_DROP_MS + 1000);
      const state = await sync(a);
      expect(ids(state)).toEqual([a.id, b!.id]);
      expect(state.squad!.moves).toBe(1);
      expect((await sync(c!)).squad).toBeNull();
    }
  });

  it("does not revive someone who comes back too late", async () => {
    const { id, people } = await squadOf(2);
    const [a, b] = people;
    await age(b!, "seen_at", SQUAD_DROP_MS + 1000);
    expect((await sync(b!)).squad).toBeNull();
    expect((await sync(a)).squad).toBeNull();
    expect(await count("squads", id)).toBe(0);
  });

  it("writes only when something changed or the last word is old", async () => {
    const { people } = await squadOf(2);
    const [a] = people;
    const seen = () => db().prepare("SELECT seen_at FROM squad_members WHERE user_id = ?").bind(a.id).first<number>("seen_at");
    await age(a, "seen_at", 10_000);
    const before = await seen();
    await sync(a);
    expect(await seen()).toBe(before);
    await age(a, "seen_at", 25_000);
    await sync(a);
    expect(await seen()).toBeGreaterThan(Date.now() - 5_000);
  });
});

describe("leaving", () => {
  it("ends the squad when one person is left", async () => {
    const { id, people } = await squadOf(3);
    const [a, b, c] = people;
    expect((await post(a, "leave")).body.squad).toBeNull();
    expect(ids(await sync(b!))).toEqual([b!.id, c!.id]);
    await post(b!, "leave");
    expect((await sync(c!)).squad).toBeNull();
    expect(await count("squads", id)).toBe(0);
    expect((await post(c!, "leave")).status).toBe(200);
  });

  it("removes a deleted account everywhere and moves the rest if they were waiting", async () => {
    const { id, people } = await squadOf(3);
    const [a, b, c] = people;
    await ready(a);
    await ready(b!);
    expect((await api("DELETE", "/v2/me", { token: c!.token })).status).toBe(200);
    expect(await count("squad_members", id)).toBe(2);
    expect((await db().prepare("SELECT moves FROM squads WHERE id = ?").bind(id).first<number>("moves"))).toBe(1);
  });
});
