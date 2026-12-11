import type { Game } from "@jamful/shared";
import { matchRegistryGame, normalizeRegistryUrl, type LikeRecord } from "@jamful/extension-core";
import registryPayload from "../../../data/registry.v1.json";

/** A registry game with what the Curated tab shows and filters by. */
export type RegistryGame = Game & {
  genres?: string[];
  multiplayer?: boolean;
  /** Cover file name under `COVERS_BASE`. */
  cover?: string;
  /** True when the game was down at the last check. */
  down?: boolean;
};

type RegistryFile = {
  games?: RegistryGame[];
};

const payload = registryPayload as RegistryFile;

/**
 * Bundled game registry. Since Social v2 it is metadata only (canonical URL,
 * name, icon when a liked page matches) and the source of the Discover list.
 * It no longer drives play detection.
 */
export const bundledGames: RegistryGame[] = Array.isArray(payload.games) ? payload.games : [];

/** Games offered on the Curated tab: everything in the registry that was up at the last check. */
export const curatedGames: RegistryGame[] = bundledGames.filter((g) => !g.down);

/** Genres present in Curated, most games first. */
export const curatedGenres: string[] = (() => {
  const counts = new Map<string, number>();
  for (const g of curatedGames) for (const genre of g.genres ?? []) counts.set(genre, (counts.get(genre) ?? 0) + 1);
  return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([genre]) => genre);
})();

const COVERS_BASE = (import.meta.env.WXT_COVERS_BASE_URL || "https://jamful.social/covers").replace(/\/+$/, "");

/**
 * Hosted cover for a curated game, or null. Loading it is a request to
 * jamful.social, so it is used on the Curated tab only, never for liked games
 * (which would tell the server what you liked).
 */
export function curatedCoverUrl(game: RegistryGame): string | null {
  return game.cover ? `${COVERS_BASE}/${game.cover}` : null;
}

/** Registry game for a page URL (longest URL prefix wins), or null. */
export function findRegistryGame(pageUrl: string): RegistryGame | null {
  return matchRegistryGame(pageUrl, bundledGames);
}

/** Registry games the user has not liked yet, for the library's Discover section. */
export function discoverGames(likes: readonly Pick<LikeRecord, "url" | "registryGameId">[]): RegistryGame[] {
  const likedIds = new Set(likes.map((l) => l.registryGameId).filter(Boolean));
  const likedUrls = new Set(likes.map((l) => l.url));
  return bundledGames.filter((g) => {
    if (likedIds.has(g.id)) return false;
    const url = normalizeRegistryUrl(g.url);
    return !!url && !likedUrls.has(url);
  });
}

/** The registry URL with a scheme, suitable for opening in a tab. */
export function registryGameUrl(game: Pick<Game, "url">): string {
  return normalizeRegistryUrl(game.url) ?? game.url;
}
