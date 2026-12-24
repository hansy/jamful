import { matchRegistryGame } from "./games";
import { ApiError } from "./http";
import { normalizeGameUrl } from "./presence";
import { isPublicHost } from "./usage";

/**
 * The normalized URL of a game someone is on, or `invalid_request`. Private and
 * local addresses are refused, as in usage reports, except under the dev flag.
 */
export function requireGameUrl(raw: unknown, allowInsecureLocal: boolean): string {
  if (typeof raw !== "string" || !raw || raw.length > 4096) {
    throw new ApiError("invalid_request", "url is required.");
  }
  const url = normalizeGameUrl(raw, { allowInsecureLocal });
  if (!url || (!allowInsecureLocal && !isPublicHost(new URL(url).hostname))) {
    throw new ApiError("invalid_request", "url must be an https:// game page.");
  }
  return url;
}

/**
 * Which `RoomDO` a normalized URL belongs to. Pages of one registry game share
 * it. Keyed by the game's address: registry ids are hostnames, and several
 * games can share one.
 */
export function gameKey(url: string): string {
  const game = matchRegistryGame(url);
  const home = game ? normalizeGameUrl(game.url, { allowInsecureLocal: false }) : null;
  return home ? `g:${home}` : `u:${url}`;
}

export function gameRoom(env: Env, url: string) {
  return env.ROOM.get(env.ROOM.idFromName(gameKey(url)));
}
