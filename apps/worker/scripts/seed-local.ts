/**
 * Fills the local D1 database with people to try Jamful with. Never anything remote.
 *
 *   bun run seed:local -- [small|big|empty ...] [--persist-to <dir>]
 *
 * small (the default): `tester` with the people from the design.
 * big: `tester-100`, `tester-1000` and `tester-curated`.
 * empty: `tester-0`.
 *
 * Sign in as anyone seeded with `<name>@example.test`, and read the code from /v2/dev/outbox.
 * Running a size again puts its people back as they were.
 */
import { packAvatar, outfits, normalize } from "@jamful/avatar";
import { execFileSync } from "node:child_process";
import { createHash, createHmac } from "node:crypto";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { newTid } from "../src/atproto/tid";
import { normalizeGameUrl } from "../src/presence";
import { CAST, FIRST_GAMES, pictured, type GameKey } from "./cast";

const workerDir = resolve(dirname(fileURLToPath(import.meta.url)), "..");

// Only these two options exist, so there is no way to point this at a remote database.
const { values, positionals } = parseArgs({
  options: { "persist-to": { type: "string" } },
  allowPositionals: true,
});
const SIZES = ["small", "big", "empty"] as const;
type Size = (typeof SIZES)[number];
const sizes = (positionals.length ? positionals : ["small"]) as Size[];
if (sizes.some((size) => !SIZES.includes(size))) throw new Error(`Sizes are ${SIZES.join(", ")}.`);
const persistTo = values["persist-to"] ? ["--persist-to", resolve(values["persist-to"])] : [];

/** Bun reads .env.local into the environment. The value is never printed. */
const emailKey = process.env.EMAIL_HASH_KEY;
if (!emailKey) throw new Error("No EMAIL_HASH_KEY. Run this from apps/worker, after `bun run dev:setup`.");

const NOW = Date.now();
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** Presence lasts minutes without renewal. This keeps friends playing while someone tests. */
const STAYS_PLAYING = NOW + DAY;

// ---- SQL ---------------------------------------------------------------------

type Value = string | number | null;
const quote = (value: Value) =>
  value === null ? "NULL" : typeof value === "number" ? String(value) : `'${value.replace(/'/g, "''")}'`;

/** Rows gathered per table, written in the order the tables are first used here. */
const tables = new Map<string, { columns: string[]; rows: string[] }>();
for (const [table, columns] of Object.entries({
  users: "id username username_norm username_is_generated email_hash avatar friend_code created_at updated_at last_login_at",
  friendships: "user_id friend_user_id created_at",
  follows: "follower_user_id followed_user_id created_at",
  saved_games: "user_id key url title saved_at curated_key curated_at",
  presence_current: "user_id session_id url title started_at last_seen_at",
})) {
  tables.set(table, { columns: columns.split(" "), rows: [] });
}

function insert(table: string, ...row: Value[]): void {
  tables.get(table)!.rows.push(`(${row.map(quote).join(",")})`);
}

/** D1 refuses a statement over 100 KB. */
const MAX_STATEMENT = 80_000;

function statements(): string[] {
  const out: string[] = [];
  for (const [table, { columns, rows }] of tables) {
    const head = `INSERT INTO ${table} (${columns.join(",")}) VALUES\n`;
    let chunk: string[] = [];
    let bytes = 0;
    for (const row of rows) {
      const size = Buffer.byteLength(row) + 2;
      if (chunk.length && bytes + size > MAX_STATEMENT) {
        out.push(`${head}${chunk.join(",\n")};`);
        chunk = [];
        bytes = 0;
      }
      chunk.push(row);
      bytes += size;
    }
    if (chunk.length) out.push(`${head}${chunk.join(",\n")};`);
  }
  return out;
}

// ---- People and games --------------------------------------------------------

function avatar(outfit: string, color: number): string {
  return packAvatar(normalize({ ...outfits[outfit]!, color, seed: 7, energy: 55, bounce: 45 }));
}

/** The id says which size made it, so a second run can take exactly those away. */
function person(size: Size, name: string, look: string | null, code: string | null = null): string {
  const id = `usr_seed_${size}_${name}`;
  const email = createHmac("sha256", emailKey!).update(`${name}@example.test`).digest("hex");
  insert("users", id, name, name, 0, email, look, code, NOW - 30 * DAY, NOW, NOW);
  return id;
}

function friends(a: string, b: string, at: number): void {
  insert("friendships", a, b, at);
  insert("friendships", b, a, at);
}

type Game = { url: string; title: string };

function listedGame(entry: { url: string; name: string }): Game {
  return { url: normalizeGameUrl(entry.url, { allowInsecureLocal: false })!, title: entry.name };
}

const game = (key: GameKey) => listedGame(pictured(key));

/** `curatedAt` puts it on the profile. Discover only shows what was curated before today. */
function save(userId: string, { url, title }: Game, savedAt: number, curatedAt?: number): void {
  // As savedKey in src/saved.ts.
  const key = createHash("sha256").update(url).digest("hex").slice(0, 32);
  const curatedKey = curatedAt ? newTid(curatedAt) : null;
  insert("saved_games", userId, key, url, title, savedAt, curatedKey, curatedAt ?? null);
}

function playing(userId: string, { url, title }: Game, minutes: number): void {
  insert("presence_current", userId, `seed_${userId.slice(4)}_visit`.padEnd(16, "0").slice(0, 64), url, title,
    NOW - minutes * 60_000, STAYS_PLAYING);
}

/** Made-up games, with the titles that break layouts: long, not Latin, emoji. */
const TITLES = [
  "The Extraordinarily Long Adventures of Bartholomew Featherstonehaugh and the Lighthouse at the End of the World",
  "Supercalifragilisticexpialidocious_Tower_Defense_Ultimate_Remastered_Edition",
  "風の迷宮 〜忘れられた灯台〜", "Космические огороды", "별빛 우체부", "مغامرة الصحراء", "गली क्रिकेट", "Λαβύρινθος",
  "🐙 Octo Post 📮", "🚀🌕 Moon Run 🌕🚀", "Ünïcödé Fjörd Färm", "x",
  "Lantern Drift", "Paper Kingdoms", "Moss & Mortar", "Tiny Harbor", "Night Bus 9", "Sock Puppet Heist",
  "Orbit Orchard", "Gravel Kart Club",
];

function madeUp(tag: string, count: number): Game[] {
  return Array.from({ length: count }, (_, i) => {
    const round = Math.floor(i / TITLES.length);
    return { url: `https://${tag}-${i + 1}.example.com`, title: TITLES[i % TITLES.length]! + (round ? ` ${round + 1}` : "") };
  });
}

/** A fixed shuffle, so the list looks the same after every run. */
function shuffled<T extends Game>(games: T[]): T[] {
  const order = (entry: T) => createHash("sha256").update(entry.url).digest("hex");
  return [...games].sort((a, b) => order(a).localeCompare(order(b)));
}

// ---- Sizes -------------------------------------------------------------------

/** Followers who only make up a count. */
function crowd(size: Size, prefix: string, count: number, followed: string): void {
  for (let i = 1; i <= count; i += 1) {
    insert("follows", person(size, `${prefix}-${i}`, null), followed, NOW - i * HOUR);
  }
}

function small(): void {
  const tester = person("small", "tester", avatar("Wizard", 0));
  const mine: GameKey[] = ["deep", "tiny", "critters", "up", "rave", "weave"];
  const saved: GameKey[] = ["deep", "hamsters", "tiny", "critters", "up", "kart", "splash", "rave", "punch", "weave", "ascent", "spell", "beast"];
  saved.forEach((key, i) => {
    save(tester, game(key), NOW - i * HOUR, mine.includes(key) ? NOW - DAY - i * HOUR : undefined);
  });

  CAST.forEach((member, index) => {
    const id = person("small", member.name, avatar(member.outfit, member.color), member.code);
    const at = NOW - (index + 2) * DAY;
    if (member.is === "friend") friends(tester, id, at);
    if (member.is === "followed") insert("follows", tester, id, at);
    member.curated.forEach((key, i) => {
      const when = NOW - DAY - i * 7 * HOUR - index * 60_000;
      save(id, game(key), when - HOUR, when);
    });
    if (member.playing) playing(id, game(member.playing), 8 + index * 5);
    // 128 with the tester, who follows juno.
    if (member.name === "juno") crowd("small", "juno-fan", 127, id);
    if (member.name === "gus") crowd("small", "gus-fan", 41, id);
  });
}

const BIG = 1000;
const LIBRARY = 1000;
const PLAYING = 60;
/** Friends and follows who have curated something, enough to fill Discover many times over. */
const CURATORS = 200;

const ADJECTIVES = ["pixel", "mossy", "neon", "sleepy", "turbo", "paper", "lucky", "salty", "cosmic", "velvet"];
const NOUNS = ["fox", "otter", "moth", "yak", "newt", "heron", "gecko", "panda", "koi", "badger"];
const LOOKS = Object.keys(outfits);

/** Names up to the longest there can be, 18 characters, some like the ones Jamful makes up, and some with no avatar yet. */
function filler(role: "f" | "g" | "r", i: number): string {
  const adjective = ADJECTIVES[i % 10]!;
  const noun = NOUNS[Math.floor(i / 10) % 10]!;
  const name =
    i % 9 === 0 ? `${adjective}-${noun}-${role === "f" ? 1 : role === "g" ? 2 : 3}${String(i).padStart(3, "0")}`
    : i % 13 === 0 ? `${role}${i}-very-long-name`.padEnd(18, "x").slice(0, 18)
    : `${adjective.slice(0, 5)}-${noun}${role}${i}`;
  return person("big", name, i % 5 === 4 ? null : avatar(LOOKS[i % LOOKS.length]!, i % 10));
}

function big(): void {
  // A few of the addresses aren't ones the server would take.
  const usable = FIRST_GAMES.filter((entry) => normalizeGameUrl(entry.url, { allowInsecureLocal: false }));
  const up = usable.filter((entry) => !entry.down);
  // Held back from the testers' libraries, so Discover has games with covers that they haven't saved.
  const fresh = up.slice(-60).map(listedGame);
  const freshUrls = new Set(fresh.map(({ url }) => url));
  const listed = new Map(usable.map(listedGame).map((entry) => [entry.url, entry]));
  const known = [...listed.values()].filter(({ url }) => !freshUrls.has(url));
  const library = shuffled([...known, ...madeUp("made-up", LIBRARY - known.length)]);
  const discoverable = shuffled([...fresh, ...madeUp("found", 40)]);

  const testers = [["tester-100", 100], ["tester-1000", BIG], ["tester-curated", 0]].map(([name, people]) => ({
    id: person("big", name as string, avatar("Wizard", 0)),
    people: people as number,
  }));
  for (const { id } of testers) {
    library.forEach((entry, i) => save(id, entry, NOW - i * 60_000, NOW - DAY - i * 60_000));
  }

  const busy = shuffled(up.map(listedGame));
  const strangers = madeUp("playing", PLAYING);
  for (let i = 0; i < BIG; i += 1) {
    const friend = filler("f", i);
    const followed = filler("g", i);
    const other = filler("r", i);
    for (const tester of testers) {
      if (i >= tester.people) continue;
      friends(tester.id, friend, NOW - i * 60_000);
      insert("follows", tester.id, followed, NOW - i * 60_000);
      insert("follows", other, tester.id, NOW - i * 60_000);
    }
    // Every seventh plays something Jamful doesn't know, to show a long or odd title.
    if (i < PLAYING) playing(friend, i % 7 === 0 ? strangers[i / 7]! : busy[i]!, 1 + i);
    if (i < CURATORS) {
      for (const [n, id] of [friend, followed].entries()) {
        for (let j = 0; j < 3; j += 1) {
          const when = NOW - DAY - i * 60_000 - j * HOUR;
          save(id, discoverable[(i * 2 + n + j * 31) % discoverable.length]!, when, when);
        }
      }
    }
  }
}

function empty(): void {
  person("empty", "tester-0", null);
}

// ---- Write -------------------------------------------------------------------

function wrangler(...args: string[]): void {
  try {
    execFileSync("bun", ["x", "wrangler", "d1", ...args, "--local", ...persistTo], {
      cwd: workerDir,
      stdio: "pipe",
      env: { ...process.env, CI: "1" },
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch (error) {
    const { stdout, stderr } = error as { stdout?: Buffer; stderr?: Buffer };
    // The end of it: the start can repeat a whole statement.
    throw new Error(`wrangler failed (it needs Node 20 or later):\n${`${stdout}\n${stderr}`.slice(-1500)}`);
  }
}

const build = { small, big, empty };
for (const size of sizes) build[size]();

const sql = [
  // Everything a person has goes with them.
  ...sizes.map((size) => `DELETE FROM users WHERE id GLOB 'usr_seed_${size}_*';`),
  ...statements(),
  // Something for Random game: the first list, without the games known to be down. Nothing reviewed is changed.
  `UPDATE games SET status = 'approved' WHERE status = 'new' AND url NOT IN (${FIRST_GAMES.filter((entry) => entry.down)
    .map((entry) => quote(normalizeGameUrl(entry.url, { allowInsecureLocal: false })))
    .join(",")});`,
].join("\n");

const dir = mkdtempSync(join(tmpdir(), "jamful-seed-"));
try {
  const file = join(dir, "seed.sql");
  writeFileSync(file, sql);
  wrangler("migrations", "apply", "JAMFUL_D1");
  wrangler("execute", "JAMFUL_D1", "--file", file);
} finally {
  rmSync(dir, { recursive: true, force: true });
}
console.log(`Seeded ${sizes.join(", ")}: ${tables.get("users")!.rows.length} people.`);
