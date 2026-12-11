/** Curated games: the registry, served in pages. Public and read-only. */
import {
  CURATED_MAX_PAGE_SIZE,
  CURATED_PAGE_SIZE,
  type CuratedGame,
  type CuratedGamesResponse,
  type Game,
} from "@jamful/shared";
import { getRegistryGames } from "../games";
import { json } from "../http";
import type { Router } from "../router";

/** What scripts/build-registry.ts writes per game, beyond the shared `Game` fields. */
type RegistryGame = Game & { genres?: string[]; multiplayer?: boolean; cover?: string; down?: boolean };

type Entry = { game: CuratedGame; haystack: string };

let cache: { entries: Entry[]; genres: string[] } | null = null;

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return "";
  }
}

/** Games that were up at the last check, in registry order, with the genre list by popularity. */
function curated(): { entries: Entry[]; genres: string[] } {
  if (cache) return cache;
  const counts = new Map<string, number>();
  const entries: Entry[] = [];
  for (const g of getRegistryGames() as RegistryGame[]) {
    if (g.down) continue;
    const genres = Array.isArray(g.genres) ? g.genres : [];
    for (const genre of genres) counts.set(genre, (counts.get(genre) ?? 0) + 1);
    entries.push({
      game: { id: g.id, name: g.name, url: g.url, genres, multiplayer: g.multiplayer === true, cover: g.cover ?? null },
      haystack: `${g.name} ${hostOf(g.url)}`.toLowerCase(),
    });
  }
  const genres = [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([genre]) => genre);
  cache = { entries, genres };
  return cache;
}

function intParam(raw: string | null, fallback: number, min: number, max: number): number {
  const n = raw == null ? NaN : Number.parseInt(raw, 10);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
}

export function registerGamesRoutes(router: Router): void {
  router.get("/v2/games", ({ url }) => {
    const { entries, genres } = curated();
    const genre = url.searchParams.get("genre");
    const players = url.searchParams.get("players");
    const q = (url.searchParams.get("q") ?? "").trim().toLowerCase().slice(0, 64);
    const limit = intParam(url.searchParams.get("limit"), CURATED_PAGE_SIZE, 1, CURATED_MAX_PAGE_SIZE);
    const offset = intParam(url.searchParams.get("cursor"), 0, 0, Number.MAX_SAFE_INTEGER);

    const matches = entries.filter(
      ({ game, haystack }) =>
        (!genre || game.genres.includes(genre)) &&
        (players === "multi" ? game.multiplayer : players === "solo" ? !game.multiplayer : true) &&
        (!q || haystack.includes(q)),
    );
    const page = matches.slice(offset, offset + limit).map((e) => e.game);
    const body: CuratedGamesResponse = {
      games: page,
      next_cursor: offset + limit < matches.length ? String(offset + limit) : null,
      total: matches.length,
      genres,
    };
    // The list only changes with a deploy, and nothing in it is personal.
    return json(body, 200, { "cache-control": "public, max-age=300" });
  });
}
