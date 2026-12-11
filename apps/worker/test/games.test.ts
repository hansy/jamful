import { CURATED_MAX_PAGE_SIZE, CURATED_PAGE_SIZE, type CuratedGamesResponse } from "@jamful/shared";
import { describe, expect, it } from "vitest";
import { api } from "./helpers";

async function games(query = ""): Promise<{ status: number; body: CuratedGamesResponse }> {
  const res = await api("GET", `/v2/games${query}`);
  return { status: res.status, body: res.body as CuratedGamesResponse };
}

describe("GET /v2/games", () => {
  it("serves the first page without an account", async () => {
    const { status, body } = await games();
    expect(status).toBe(200);
    expect(body.games).toHaveLength(CURATED_PAGE_SIZE);
    expect(body.total).toBeGreaterThan(CURATED_PAGE_SIZE);
    expect(body.next_cursor).toBe(String(CURATED_PAGE_SIZE));
    expect(body.genres.length).toBeGreaterThan(0);
    expect(Object.keys(body.games[0]!).sort()).toEqual(["cover", "genres", "id", "multiplayer", "name", "url"]);
  });

  it("pages through without repeating a game", async () => {
    const first = await games("?limit=20");
    const second = await games(`?limit=20&cursor=${first.body.next_cursor}`);
    const urls = new Set([...first.body.games, ...second.body.games].map((g) => g.url));
    expect(urls.size).toBe(40);
    const last = await games(`?limit=20&cursor=${first.body.total - 5}`);
    expect(last.body.games).toHaveLength(5);
    expect(last.body.next_cursor).toBeNull();
  });

  it("filters by genre, players and search text", async () => {
    const all = await games();
    const genre = all.body.genres[0]!;
    const filtered = await games(`?genre=${encodeURIComponent(genre)}&players=multi&limit=${CURATED_MAX_PAGE_SIZE}`);
    expect(filtered.body.total).toBeGreaterThan(0);
    expect(filtered.body.total).toBeLessThan(all.body.total);
    expect(filtered.body.games.every((g) => g.genres.includes(genre) && g.multiplayer)).toBe(true);

    const name = all.body.games[0]!.name;
    const found = await games(`?q=${encodeURIComponent(name.toUpperCase())}`);
    expect(found.body.games.some((g) => g.name === name)).toBe(true);

    expect((await games("?genre=NoSuchGenre")).body).toMatchObject({ games: [], total: 0, next_cursor: null });
  });

  it("clamps an oversized limit", async () => {
    expect((await games("?limit=5000")).body.games).toHaveLength(CURATED_MAX_PAGE_SIZE);
  });
});
