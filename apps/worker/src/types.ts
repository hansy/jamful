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
