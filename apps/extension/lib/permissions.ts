/**
 * Firefox's data consent. Jamful never asks for access to a site.
 *
 * `permissions.request` must be called synchronously inside a user gesture
 * (click handler), before any `await`.
 */
import { browser } from "wxt/browser";
import { IS_FIREFOX } from "./build-flags";

/**
 * Firefox only (built-in data consent, Firefox 140+): data types the server
 * receives once someone has an account. Declared as optional in the manifest
 * and requested before the first thing that makes one. Chrome has no equivalent;
 * these helpers resolve true there.
 */
export const SOCIAL_DATA_COLLECTION = [
  "authenticationInfo",
  "personallyIdentifyingInfo",
  "browsingActivity",
] as const;
/** The same for usage stats. */
const STATS_DATA_COLLECTION = ["technicalAndInteraction", "browsingActivity"] as const;
export type DataCollectionType = (typeof SOCIAL_DATA_COLLECTION | typeof STATS_DATA_COLLECTION)[number];

type PermissionsWithDataCollection = {
  request(p: { data_collection: string[] }): Promise<boolean>;
  contains(p: { data_collection: string[] }): Promise<boolean>;
};

function request(types: readonly DataCollectionType[]): Promise<boolean> {
  if (!IS_FIREFOX) return Promise.resolve(true);
  try {
    const perms = browser.permissions as unknown as PermissionsWithDataCollection;
    return perms.request({ data_collection: [...types] }).catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

/**
 * Ask for social data consent. Call synchronously in the click handler that
 * leads to an account. Always true on Chrome.
 */
export const requestSocialConsent = (): Promise<boolean> => request(SOCIAL_DATA_COLLECTION);

/** Ask for usage stats. Call synchronously in the click handler that turns them on. Always true on Chrome. */
export const requestStatsConsent = (): Promise<boolean> => request(STATS_DATA_COLLECTION);

export const hasStatsConsent = (): Promise<boolean> => hasDataConsent(...STATS_DATA_COLLECTION);

/** True when all of these data types may be sent (always true on Chrome). */
export async function hasDataConsent(...types: DataCollectionType[]): Promise<boolean> {
  if (!IS_FIREFOX) return true;
  try {
    const perms = browser.permissions as unknown as PermissionsWithDataCollection;
    return await perms.contains({ data_collection: types });
  } catch {
    return false;
  }
}
