import { optionalVar } from "../http";

/** Public: anyone can read who follows whom, as on Bluesky. */
export const FOLLOW_COLLECTION = "social.jamful.graph.follow";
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
};

/** Null until all four are set. Everything else then works without AT Protocol. */
export function atprotoConfig(env: Env): AtprotoConfig | null {
  const pdsUrl = optionalVar(env, "ATPROTO_PDS_URL");
  const adminPassword = optionalVar(env, "ATPROTO_PDS_ADMIN_PASSWORD");
  const handleDomain = optionalVar(env, "ATPROTO_HANDLE_DOMAIN");
  const accountKey = optionalVar(env, "ATPROTO_ACCOUNT_KEY");
  if (!pdsUrl || !adminPassword || !handleDomain || !accountKey) return null;
  return { pdsUrl: pdsUrl.replace(/\/+$/, ""), adminPassword, handleDomain: handleDomain.toLowerCase(), accountKey };
}
