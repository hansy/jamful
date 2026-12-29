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
  /** 32 bytes as hex. Encrypts the account passwords and sessions Jamful holds. */
  accountKey: string;
  /** For people who bring their own account. Null keeps that off. */
  client: ClientConfig | null;
  /** The server where Jamful makes accounts for everyone else. Null: they have none. */
  pds: PdsConfig | null;
};

export type PdsConfig = {
  url: string;
  adminPassword: string;
  /** Handles are `<name>.<handleDomain>`. */
  handleDomain: string;
};

export type ClientConfig = {
  /** This API's own address, without a slash at the end. */
  apiUrl: string;
  siteUrl: string;
  /** Private key as a JWK. Proves to other hosts that a request is Jamful's. Null in local dev, which needs none. */
  signingKey: string | null;
};

/** In local dev, the plain address that Google, X and AT Protocol hosts send people back to. They refuse `*.localhost`. */
export function loopbackApiUrl(env: Env): string | null {
  const url = optionalVar(env, "API_URL")?.replace(/\/+$/, "");
  return url && /^http:\/\/127\.0\.0\.1(:\d+)?$/.test(url) ? url : null;
}

/** Null until there is a key, and people's own accounts or a server to use it for. Everything else works without. */
export function atprotoConfig(env: Env): AtprotoConfig | null {
  const accountKey = optionalVar(env, "ATPROTO_ACCOUNT_KEY");
  if (!accountKey) return null;
  const client = clientConfig(env);
  const pds = pdsConfig(env);
  return client || pds ? { accountKey, client, pds } : null;
}

function clientConfig(env: Env): ClientConfig | null {
  const siteUrl = optionalVar(env, "SITE_URL") ?? "https://jamful.social";
  const loopback = loopbackApiUrl(env);
  if (loopback) return { apiUrl: loopback, siteUrl, signingKey: null };
  const signingKey = optionalVar(env, "ATPROTO_CLIENT_KEY");
  const apiUrl = optionalVar(env, "API_URL")?.replace(/\/+$/, "");
  return signingKey && apiUrl ? { apiUrl, siteUrl, signingKey } : null;
}

function pdsConfig(env: Env): PdsConfig | null {
  const url = optionalVar(env, "ATPROTO_PDS_URL");
  const adminPassword = optionalVar(env, "ATPROTO_PDS_ADMIN_PASSWORD");
  const handleDomain = optionalVar(env, "ATPROTO_HANDLE_DOMAIN");
  if (!url || !adminPassword || !handleDomain) return null;
  return { url: url.replace(/\/+$/, ""), adminPassword, handleDomain: handleDomain.toLowerCase() };
}
