/**
 * Maps data/games.json → bundled registry payload (games array + updated_at).
 * Run: bun scripts/build-registry.ts
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

type SeedRow = {
  game_host: string;
  game_name: string;
  game_url: string;
  genre?: string;
  multiplayer?: string;
  is_up?: number | string;
};

type RegistryPayload = {
  games: Array<{
    id: string;
    name: string;
    url: string;
    icon_url: string;
    /** Up to three of `GENRES`, in the order the developer gave them. */
    genres: string[];
    multiplayer: boolean;
    /** File under jamful.social/covers/, from data/covers.json (scripts/fetch-curated-covers.ts). */
    cover?: string;
    /** Present (true) only when the game was down at the last check; such games stay out of Curated. */
    down?: true;
  }>;
  updated_at: number;
};

/** The genres Curated can be filtered by. Free-text tags outside this list are dropped. */
const GENRES = [
  "Action",
  "Shooter",
  "Strategy",
  "Simulation",
  "Adventure",
  "Puzzle",
  "RPG",
  "Racing",
  "Platformer",
  "Arcade",
  "Horror",
  "Roguelite",
];
const GENRE_ALIASES: Record<string, string> = {
  roguelike: "Roguelite",
  "rogue-like": "Roguelite",
  "rogue-lite": "Roguelite",
};

function genresOf(raw: string | undefined): string[] {
  const out: string[] = [];
  for (const part of (raw ?? "").split(/[,/]/)) {
    const key = part.trim().toLowerCase();
    const genre =
      GENRE_ALIASES[key] ?? GENRES.find((g) => g.toLowerCase() === key);
    if (genre && !out.includes(genre)) out.push(genre);
  }
  return out.slice(0, 3);
}

const root = fileURLToPath(new URL("..", import.meta.url));

async function readExistingRegistry(
  outPath: string,
): Promise<RegistryPayload | null> {
  try {
    const raw = await readFile(outPath, "utf-8");
    const parsed = JSON.parse(raw) as Partial<RegistryPayload>;
    if (!Array.isArray(parsed.games) || typeof parsed.updated_at !== "number") {
      return null;
    }
    return parsed as RegistryPayload;
  } catch {
    return null;
  }
}

async function main(): Promise<void> {
  const raw = await readFile(join(root, "data/games.json"), "utf-8");
  const rows = JSON.parse(raw) as SeedRow[];
  let covers: Record<string, { file: string }> = {};
  try {
    covers = JSON.parse(
      await readFile(join(root, "data/covers.json"), "utf-8"),
    ) as typeof covers;
  } catch {
    /* no covers fetched yet */
  }
  const games = rows.map((row) => {
    const url = row.game_url.replace(/\/+$/, "") || row.game_url;
    return {
      id: row.game_host,
      name: row.game_name,
      url,
      icon_url: "",
      genres: genresOf(row.genre),
      multiplayer: row.multiplayer === "Yes",
      ...(covers[url] ? { cover: covers[url].file } : {}),
      ...(String(row.is_up ?? "1") === "0" ? { down: true as const } : {}),
    };
  });
  const outDir = join(root, "data");
  await mkdir(outDir, { recursive: true });
  const outPath = join(outDir, "registry.v1.json");
  const existing = await readExistingRegistry(outPath);
  const updatedAt =
    existing && JSON.stringify(existing.games) === JSON.stringify(games)
      ? existing.updated_at
      : Date.now();
  const payload: RegistryPayload = { games, updated_at: updatedAt };
  await writeFile(outPath, JSON.stringify(payload, null, 0), "utf-8");
  console.log(`Wrote ${games.length} games to ${outPath}`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
