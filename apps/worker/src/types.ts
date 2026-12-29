export type JWTPayload = {
  sub: string;
  /** Issued to an anonymous account. It stops working once that is a Jamful account. */
  anonymous?: boolean;
};
