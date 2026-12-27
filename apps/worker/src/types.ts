export type JWTPayload = {
  sub: string;
  /** X user id. Present in v1 tokens only. */
  xid?: string;
  name?: string;
  av?: string;
};
