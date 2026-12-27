/** The website's address: profiles, invites, the page a sign-in ends on, and who may message the extension. */
import { PRODUCT_METADATA } from "@jamful/shared";

export const DEFAULT_DEV_SITE_URL = "https://jamful.localhost";

/** Origin of `WXT_SITE_URL`, else the default for the kind of build. Throws on something that is not a web address. */
export function resolveSiteUrl(raw: string | null | undefined, development: boolean): string {
  const value = raw?.trim() || (development ? DEFAULT_DEV_SITE_URL : PRODUCT_METADATA.siteUrl);
  const url = new URL(value);
  if (url.protocol !== "https:" && !(development && url.protocol === "http:")) {
    throw new Error(`Invalid WXT_SITE_URL "${value}". Expected an https:// origin.`);
  }
  return url.origin;
}
