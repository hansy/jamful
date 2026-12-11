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
import { STORAGE_KEYS } from "./storage-keys";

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

/** Background only: note host patterns the browser reports as granted (see `STORAGE_KEYS.allowedBefore`). */
export async function rememberAllowed(patterns: readonly string[] | undefined): Promise<void> {
  if (!patterns || patterns.length === 0) return;
  try {
    const key = STORAGE_KEYS.allowedBefore;
    const stored = (await browser.storage.local.get(key))[key];
    const known = new Set<string>(Array.isArray(stored) ? (stored as string[]) : []);
    const before = known.size;
    for (const p of patterns) known.add(p);
    if (known.size !== before) await browser.storage.local.set({ [key]: [...known] });
  } catch {
    /* the UI then assumes a prompt will appear, which is the safe wording */
  }
}

/**
 * Will the browser show its own permission prompt if Jamful asks for this page's site now?
 * Not when the site is already allowed, and (in Chrome) not when it was allowed before:
 * Chrome re-grants those silently.
 */
export async function willPromptFor(url: string): Promise<boolean> {
  const pattern = hostPermissionPattern(url);
  if (!pattern || !canTrackUrl(url)) return false;
  if (await hasHostPermission(url)) return false;
  if (IS_FIREFOX) return true;
  try {
    const key = STORAGE_KEYS.allowedBefore;
    const stored = (await browser.storage.local.get(key))[key];
    return !(Array.isArray(stored) && (stored as string[]).includes(pattern));
  } catch {
    return true;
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
