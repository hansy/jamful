import type { Game } from "@jamful/shared";

export type RegistryPayload = {
  games: Game[];
  updated_at: number;
};

export type JWTPayload = {
  sub: string;
  /** X user id. Present in v1 tokens only. */
  xid?: string;
  name?: string;
  av?: string;
};

/** A presence session as tracked by `UserPresenceDO`. */
export type PresenceGame = {
  /** Normalized origin + path. */
  url: string;
  title: string | null;
  join_url: string | null;
};

export type PresenceSessionStartedMessage = {
  /** Also re-sent when the title or join_url changes, and every few minutes as a refresh. */
  kind: "session_started";
  user_id: string;
  session_id: string;
  url: string;
  title: string | null;
  join_url: string | null;
  started_at: number;
  emitted_at: number;
};

export type PresenceSessionStoppedMessage = {
  kind: "session_stopped";
  user_id: string;
  session_id: string;
  started_at: number;
  emitted_at: number;
};

export type PresenceQueueMessage =
  | PresenceSessionStartedMessage
  | PresenceSessionStoppedMessage;

export type SessionBlob = PresenceGame & {
  session_id: string;
  started_at: number;
  last_seen_at: number;
  /** When session_started was last sent for this session. */
  last_emitted_at: number;
  user_id: string;
};
