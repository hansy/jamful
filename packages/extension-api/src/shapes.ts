/** Checks on the answers that lists, squads and removals are built on. */
import type {
  DiscoverResponse,
  FollowsResponse,
  ProfileResponse,
  RandomGamesResponse,
  SavedGamesResponse,
  SharedGame,
  SquadState,
  UserPreview,
} from "@jamful/shared";

type Fields = Record<string, unknown>;

const isObject = (v: unknown): v is Fields => typeof v === "object" && v !== null && !Array.isArray(v);
const isList = (v: unknown, item: (v: unknown) => boolean): boolean => Array.isArray(v) && v.every(item);
const isText = (v: unknown): v is string => typeof v === "string" && v.length > 0;

const isPerson = (v: unknown): v is UserPreview => isObject(v) && isText(v.id) && isText(v.username);
const isGame = (v: unknown): boolean => isObject(v) && isText(v.url) && typeof v.title === "string";
const isGameOrNull = (v: unknown): boolean => v === null || isGame(v);
const isKnownGame = (v: unknown): boolean => isGame(v) && Array.isArray((v as Fields).genres);
const isSharedGame = (v: unknown): v is SharedGame => isKnownGame(v);

export function isFollows(v: unknown): v is FollowsResponse {
  return isObject(v) && isList(v.following, isPerson);
}

export function isProfile(v: unknown): v is ProfileResponse {
  return isObject(v) && isPerson(v.user) && isList(v.games, isSharedGame);
}

export function isRandomGames(v: unknown): v is RandomGamesResponse {
  return isObject(v) && isList(v.games, isKnownGame);
}

export function isDiscover(v: unknown): v is DiscoverResponse {
  return isObject(v) && isList(v.games, (g) => isSharedGame(g) && isList((g as unknown as Fields).people, isPerson));
}

export function isSavedGames(v: unknown): v is SavedGamesResponse {
  const isSaved = (g: unknown) => {
    if (!isKnownGame(g)) return false;
    const { saved_at, curated_at } = g as Fields;
    return typeof saved_at === "number" && (curated_at === null || typeof curated_at === "number");
  };
  return isObject(v) && isList(v.games, isSaved);
}

export function isSquadState(v: unknown): v is SquadState {
  if (!isObject(v)) return false;
  const { squad, invite } = v;
  const squadOk =
    squad === null ||
    (isObject(squad) &&
      isText(squad.id) &&
      typeof squad.moves === "number" &&
      isGameOrNull(squad.game) &&
      isList(squad.members, (m) => isObject(m) && isPerson(m.user)) &&
      isList(squad.invited, isPerson));
  const inviteOk =
    invite === null ||
    (isObject(invite) &&
      isText(invite.squad_id) &&
      isPerson(invite.from) &&
      isList(invite.members, isPerson) &&
      isGameOrNull(invite.game));
  return squadOk && inviteOk;
}
