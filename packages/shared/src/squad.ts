/**
 * Squads: up to `SQUAD_MAX` friends playing the same game (docs/DESIGN.md).
 *
 * All state is in D1 and every route returns the whole `SquadState`, so nothing holds a connection.
 * The extension syncs every `SQUAD_POPUP_MS` while the popup is open and about every half minute
 * while it is closed. Whoever syncs also tidies up: members gone too long and old invites are removed
 * then, and if that leaves everyone ready the squad moves. There is no job to run.
 */
import type { UserPreview } from "./social";

export const SQUAD_MAX = 5;
export const SQUAD_POPUP_MS = 2_000;
/** Without a sync for this long someone counts as away, as if they had closed the game. */
export const SQUAD_SILENT_MS = 90_000;
/** Away for this long and you are out. */
export const SQUAD_DROP_MS = 3 * 60_000;
export const SQUAD_INVITE_TTL_MS = 30 * 60_000;

export type SquadGame = { url: string; title: string };

export type SquadMember = {
  user: UserPreview;
  ready: boolean;
  /** Closed the game, or their browser went quiet. */
  away: boolean;
};

export type Squad = {
  id: string;
  /** Null until there is one, when the squad was started away from any game. */
  game: SquadGame | null;
  /** Goes up by one each time the squad moves. A browser that sees a higher number than it last followed opens `game`. */
  moves: number;
  /** In the order they joined, you included. */
  members: SquadMember[];
  /** Asked and not answered yet. Members and invited together never exceed `SQUAD_MAX`. */
  invited: UserPreview[];
};

export type SquadInvite = {
  squad_id: string;
  from: UserPreview;
  members: UserPreview[];
  game: SquadGame | null;
};

export type SquadState = {
  squad: Squad | null;
  /** The newest invite waiting for you. Null while you are in a squad with someone else. */
  invite: SquadInvite | null;
};

/** `POST /v2/squad/sync`. `present`: the squad's game is still open in a tab, or there is no game yet. */
export type SquadSyncRequest = { present: boolean };
/** `POST /v2/squad/invite`. Starts a squad when you have none, on `game` if you are on one. */
export type SquadInviteRequest = { user_id: string; game?: SquadGame };
/** `POST /v2/squad/join` and `POST /v2/squad/decline`. Joining leaves any squad you were in. */
export type SquadAnswerRequest = { squad_id: string };
/**
 * `POST /v2/squad/ready`. When it makes everyone ready, the reply already has the next game.
 * `moves` as the player saw it: a press that arrives after the squad has moved on does nothing.
 */
export type SquadReadyRequest = { ready: boolean; moves: number };
/* `POST /v2/squad/leave` has an empty object as body. */
