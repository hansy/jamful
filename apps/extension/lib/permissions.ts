/**
 * Host permission and Firefox data-consent helpers.
 *
 * IMPORTANT for UI code: `permissions.request` must be called synchronously
 * inside a user gesture (click handler) — before any `await`. The `request*`
 * functions here call it synchronously and return the promise, so call them
 * first thing in the handler, e.g. `onClick={() => void requestTrackingPermission(like.url)}`.
 */
import { browser } from "wxt/browser";
import { hostPermissionPattern, isUrlCoveredByPatterns } from "@jamful/extension-core";
import { IS_FIREFOX } from "./build-flags";

/** Host patterns that may be requested at runtime or are always granted (manifest). */
export function declaredHostPatterns(): string[] {
  const m = browser.runtime.getManifest() as {
    optional_host_permissions?: string[];
    host_permissions?: string[];
  };
  return [...(m.optional_host_permissions ?? []), ...(m.host_permissions ?? [])];
}

/** True when play tracking can be enabled for this URL in this build (https, or localhost in dev). */
export function canTrackUrl(url: string): boolean {
  return isUrlCoveredByPatterns(url, declaredHostPatterns());
}

export async function hasHostPermission(url: string): Promise<boolean> {
  const pattern = hostPermissionPattern(url);
  if (!pattern || !canTrackUrl(url)) return false;
  try {
    return await browser.permissions.contains({ origins: [pattern] });
  } catch {
    return false;
  }
}

/**
 * Ask for host permission for the given page URLs (one dialog for all).
 * Call synchronously from a click handler. Resolves false when denied, when
 * nothing is requestable, or when the browser refused (no user gesture).
 * In Chrome the popup may close while the dialog is open; the background
 * reconciles likes through `permissions.onAdded`, so this promise may never
 * resolve in a closed popup. That is fine.
 */
export function requestHostPermissions(urls: readonly string[]): Promise<boolean> {
  const patterns = [
    ...new Set(
      urls
        .filter((u) => canTrackUrl(u))
        .map((u) => hostPermissionPattern(u))
        .filter((p): p is string => !!p),
    ),
  ];
  if (patterns.length === 0) return Promise.resolve(false);
  try {
    return browser.permissions.request({ origins: patterns }).catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

/** Remove host permission patterns (no gesture needed). */
export async function removeHostPatterns(patterns: readonly string[]): Promise<void> {
  if (patterns.length === 0) return;
  try {
    await browser.permissions.remove({ origins: [...patterns] });
  } catch {
    /* required permissions (E2E/dev localhost) cannot be removed; ignore */
  }
}

// ---- Firefox data collection consent ------------------------------------------

/**
 * Firefox only (built-in data consent, Firefox 140+): data types the server
 * receives once the user uses social features. Declared as optional in the
 * manifest and requested at the first social action. Chrome has no equivalent;
 * these helpers resolve true there.
 */
export const SOCIAL_DATA_COLLECTION = [
  "authenticationInfo",
  "personallyIdentifyingInfo",
  "browsingActivity",
  // Feedback text written to a game's developer.
  "personalCommunications",
] as const;
export type DataCollectionType = (typeof SOCIAL_DATA_COLLECTION)[number];

type PermissionsWithDataCollection = {
  request(p: { data_collection: string[] }): Promise<boolean>;
  contains(p: { data_collection: string[] }): Promise<boolean>;
};

/**
 * Ask for social data consent. Call synchronously in the click handler of the
 * first social action ("Get started", accept invite, link X...), before
 * `ensureAccount()`. Always true on Chrome.
 */
export function requestSocialConsent(): Promise<boolean> {
  if (!IS_FIREFOX) return Promise.resolve(true);
  try {
    const perms = browser.permissions as unknown as PermissionsWithDataCollection;
    return perms.request({ data_collection: [...SOCIAL_DATA_COLLECTION] }).catch(() => false);
  } catch {
    return Promise.resolve(false);
  }
}

/**
 * Firefox only: ask once, the first time someone uses Next, so they can be
 * counted on the games they visit. Everything still works if they refuse.
 */
export async function askConsentOnce(): Promise<void> {
  if (!IS_FIREFOX || localStorage.getItem("askedConsent")) return;
  localStorage.setItem("askedConsent", "1");
  await requestSocialConsent();
}

/** True when the given data type may be sent (always true on Chrome). */
export async function hasDataConsent(type: DataCollectionType): Promise<boolean> {
  if (!IS_FIREFOX) return true;
  try {
    const perms = browser.permissions as unknown as PermissionsWithDataCollection;
    return await perms.contains({ data_collection: [type] });
  } catch {
    return false;
  }
}
