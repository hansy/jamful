/**
 * Build-time configuration for the website. Values come from Vite env vars
 * (see `.env.example`) and fall back to production defaults.
 */

/** Production Chrome Web Store id of the Jamful extension. */
export const DEFAULT_EXTENSION_ID = "inokkjgpmlfdlojccnpcopcdfoghgffa";
export const DEFAULT_API_BASE_URL = "https://api.jamful.social";

function readEnv(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  const trimmed = value.trim();
  return trimmed ? trimmed : undefined;
}

/** Extension id the invite page talks to through `externally_connectable`. */
export const EXTENSION_ID =
  readEnv(import.meta.env.VITE_EXTENSION_ID) ?? DEFAULT_EXTENSION_ID;

/** Jamful API origin, without a trailing slash. */
export const API_BASE_URL = (
  readEnv(import.meta.env.VITE_API_BASE_URL) ?? DEFAULT_API_BASE_URL
).replace(/\/+$/, "");

/** Store listings besides Chrome's. Null until published: the Chrome link is shown instead. */
export const STORE_URLS: Record<"safari" | "firefox", string | null> = {
  safari: null,
  firefox: null,
};
