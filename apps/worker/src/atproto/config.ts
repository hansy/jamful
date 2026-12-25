import { optionalVar } from "../http";

/** Public: anyone can read who follows whom, as on Bluesky. */
export const FOLLOW_COLLECTION = "social.jamful.graph.follow";
/** Public, and not Jamful's own: a bookmark type that several AT Protocol apps share. */
export const CURATED_COLLECTION = "community.lexicon.bookmarks.bookmark";
/** Private: records in the user's own space, readable only through that account. */
export const SAVED_COLLECTION = "social.jamful.library.game";
export const FRIEND_COLLECTION = "social.jamful.graph.friend";
export const PRIVATE_SPACE_TYPE = "social.jamful.private";
export const PRIVATE_SPACE_KEY = "self";

export type AtprotoConfig = {
  pdsUrl: string;
  adminPassword: string;
  /** Handles are `<name>.<handleDomain>`. */
  handleDomain: string;
  /** 32 bytes as hex. Encrypts the account passwords and sessions Jamful holds. */
  accountKey: string;
  /** For people who bring their own account. Null keeps that off. */
  client: ClientConfig | null;
};

export type ClientConfig = {
  /** This API's own address, without a slash at the end. */
  apiUrl: string;
  siteUrl: string;
  /** Private key as a JWK. Proves to other hosts that a request is Jamful's. */
  signingKey: string;
};

/** Null until the first four are set. Everything else then works without AT Protocol. */
export function atprotoConfig(env: Env): AtprotoConfig | null {
  const pdsUrl = optionalVar(env, "ATPROTO_PDS_URL");
  const adminPassword = optionalVar(env, "ATPROTO_PDS_ADMIN_PASSWORD");
  const handleDomain = optionalVar(env, "ATPROTO_HANDLE_DOMAIN");
  const accountKey = optionalVar(env, "ATPROTO_ACCOUNT_KEY");
  if (!pdsUrl || !adminPassword || !handleDomain || !accountKey) return null;
  const signingKey = optionalVar(env, "ATPROTO_CLIENT_KEY");
  const apiUrl = optionalVar(env, "API_URL")?.replace(/\/+$/, "");
  return {
    pdsUrl: pdsUrl.replace(/\/+$/, ""),
    adminPassword,
    handleDomain: handleDomain.toLowerCase(),
    accountKey,
    client:
      signingKey && apiUrl
        ? { apiUrl, siteUrl: optionalVar(env, "SITE_URL") ?? "https://jamful.social", signingKey }
        : null,
  };
}
