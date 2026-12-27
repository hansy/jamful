/**
 * Plays seeded friends over the real API, so one person alone can try squads.
 *
 *   bun run bot:local -- --port 8790 gus sam [--closes] [--invites tester]
 *
 * Each bot accepts squad invites after a few seconds, opens the game the squad
 * moves to, and is ready when someone else is. `--closes` closes that game again after a while.
 * With `--invites`, the first bot named invites that person once.
 */
import type { FriendsResponse, SessionResponse, SquadState } from "@jamful/shared";
import { PRESENCE_RENEW_MS } from "@jamful/shared";
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { CAST, pictured } from "./cast";

const { values, positionals: names } = parseArgs({
  options: { port: { type: "string" }, invites: { type: "string" }, closes: { type: "boolean" } },
  allowPositionals: true,
});
if (!values.port || !names.length) {
  throw new Error("Usage: bun run bot:local -- --port <port> <name>... [--closes] [--invites <name>]");
}
// Local only: it signs in with codes that a real server never hands out.
const API = `http://127.0.0.1:${Number(values.port)}`;

/** Gentle: one round each this often. */
const TICK_MS = 5_000;
/** How long a person would take to answer. */
const THINK_MS = 3_000;
const CLOSES_AFTER_MS = 30_000;

async function call<T>(path: string, token?: string, body?: unknown): Promise<T> {
  const response = await fetch(`${API}${path}`, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(body === undefined ? {} : { "Content-Type": "application/json" }),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json();
  if (!response.ok) throw new Error(`${path}: ${response.status} ${(data as { message?: string }).message ?? ""}`);
  return data as T;
}

async function signIn(name: string): Promise<SessionResponse> {
  // Signing in by email makes an account when there is none, so look first.
  await call(`/v2/people/${encodeURIComponent(name)}`).catch(() => {
    throw new Error(`No one called ${name}. Run \`bun run seed:local\` first.`);
  });
  const email = `${name}@example.test`;
  await call("/v2/auth/email/start", undefined, { email });
  const { code } = await call<{ code: string }>(`/v2/dev/outbox?email=${encodeURIComponent(email)}`);
  return call<SessionResponse>("/v2/auth/email/verify", undefined, { email, code });
}

/** True once `key` has been around for long enough to answer it. */
function waited(seen: Map<string, number>, key: string): boolean {
  const since = seen.get(key) ?? Date.now();
  seen.set(key, since);
  return Date.now() - since >= THINK_MS;
}

async function play(name: string, bots: Set<string>, invites: string | undefined): Promise<void> {
  const { access_token: token, user } = await signIn(name);
  const say = (what: string) => console.log(`${name}: ${what}`);
  const seen = new Map<string, number>();
  /** The squad move last followed, and the game opened for it. */
  let followed = "";
  let open: { sid: string; url: string; title: string; at: number; renewed: number } | null = null;
  let closed = false;
  let invite = invites;

  /** Friends see it only when this player curated the game. */
  const show = (game: { url: string; title: string }, sid: string) =>
    call("/v2/presence", token, { sid, url: game.url, title: game.title }).catch(() => undefined);

  async function tick(): Promise<void> {
    const { friends } = await call<FriendsResponse>("/v2/friends", token);

    const present = !closed;
    let state = await call<SquadState>("/v2/squad/sync", token, { present });

    if (state.invite && waited(seen, `squad:${state.invite.squad_id}`)) {
      say(`joins ${state.invite.from.username}`);
      state = await call<SquadState>("/v2/squad/join", token, { squad_id: state.invite.squad_id });
      seen.clear();
    }

    if (invite && waited(seen, "invite")) {
      const target = friends.find((friend) => friend.username === invite);
      if (target) {
        const own = CAST.find((member) => member.name === name)?.playing;
        const game = own && { url: pictured(own).url, title: pictured(own).name };
        state = await call<SquadState>("/v2/squad/invite", token, { user_id: target.id, ...(game ? { game } : {}) });
        say(`invites ${invite}`);
      } else {
        say(`can't invite ${invite}: they aren't friends`);
      }
      invite = undefined;
    }

    const { squad } = state;
    if (!squad) {
      followed = "";
      closed = false;
      return;
    }

    const move = `${squad.id}:${squad.moves}`;
    if (squad.game && move !== followed) {
      followed = move;
      closed = false;
      const now = Date.now();
      open = { ...squad.game, sid: crypto.randomUUID(), at: now, renewed: now };
      await show(open, open.sid);
      say(`opens ${open.title}`);
    }
    if (open && !closed) {
      if (values.closes && Date.now() - open.at >= CLOSES_AFTER_MS) {
        closed = true;
        await call("/v2/presence/stop", token, { sid: open.sid });
        say(`closes ${open.title}`);
      } else if (Date.now() - open.renewed >= PRESENCE_RENEW_MS) {
        open.renewed = Date.now();
        await show(open, open.sid);
      }
    }

    // Bots follow people, not each other.
    const me = squad.members.find((member) => member.user.id === user.id);
    const asked = squad.members.some((member) => member.ready && !bots.has(member.user.username));
    if (me && !me.ready && asked && !closed && waited(seen, `ready:${move}`)) {
      await call("/v2/squad/ready", token, { ready: true, moves: squad.moves });
      seen.delete(`ready:${move}`);
      say("is ready");
    }
  }

  say("is here");
  for (;;) {
    await tick().catch((error: Error) => say(error.message));
    await sleep(TICK_MS);
  }
}

const bots = new Set(names);
await Promise.all(names.map((name, i) => play(name, bots, i === 0 ? values.invites : undefined)));
