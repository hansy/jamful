import type { Game } from "@jamful/shared";
import { matchRegistryGame, normalizeRegistryUrl, type LikeRecord } from "@jamful/extension-core";
import registryPayload from "../../../data/registry.v1.json";

/** A registry game with its cover and whether it still runs. */
export type RegistryGame = Game & {
  /** Cover file name under `COVERS_BASE`. */
  cover?: string;
  /** True when the game was down at the last check. */
  down?: boolean;
};

type RegistryFile = {
  games?: RegistryGame[];
};

const payload = registryPayload as RegistryFile;

/** Every known game: names, addresses and covers. */
export const bundledGames: RegistryGame[] = Array.isArray(payload.games) ? payload.games : [];

/** What Next picks from: the games that were up at the last check. */
export const curatedGames: RegistryGame[] = bundledGames.filter((g) => !g.down);

const COVERS_BASE = (import.meta.env.WXT_COVERS_BASE_URL || "https://jamful.social/covers").replace(/\/+$/, "");

/**
 * Hosted cover for a curated game, or null. Loading it is a request to
 * jamful.social (said on the privacy page).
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
