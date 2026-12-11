import type { Game } from "@jamful/shared";
import registryJson from "../../../data/registry.v1.json";
import { normalizeGameUrl } from "./presence";
import type { RegistryPayload } from "./types";

const registry = registryJson as RegistryPayload;

export function getRegistryGames(): Game[] {
  return registry.games ?? [];
}

type RegistryEntry = { prefix: string; game: Game };

let prefixIndex: RegistryEntry[] | null = null;

/** Registry games keyed by normalized URL, longest first. Invalid URLs are skipped. */
function registryPrefixes(): RegistryEntry[] {
  if (prefixIndex) return prefixIndex;
  const entries: RegistryEntry[] = [];
  for (const game of getRegistryGames()) {
    const prefix = normalizeGameUrl(game.url, { allowInsecureLocal: false });
    if (prefix) entries.push({ prefix, game });
  }
  entries.sort((a, b) => b.prefix.length - a.prefix.length);
  prefixIndex = entries;
  return entries;
}

/**
 * Longest registry URL that equals `url` or is a path-segment prefix of it.
 * `url` must already be normalized.
 */
export function matchRegistryGame(url: string): Game | null {
  for (const { prefix, game } of registryPrefixes()) {
    if (url === prefix || url.startsWith(`${prefix}/`)) return game;
  }
  return null;
}
