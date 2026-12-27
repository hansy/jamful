/**
 * Build-time flags. These are replaced with literals by Vite, so code guarded
 * by them is removed from builds where they are false.
 */
import { resolveSiteUrl } from "./site-url";

/** `WXT_E2E=1` build (see README "E2E build mode"). Never set for store builds. */
export const IS_E2E_BUILD: boolean = import.meta.env.WXT_E2E === "1";

/** Development build (`wxt` dev server or a `--mode development` build). */
export const IS_DEV_BUILD: boolean = import.meta.env.DEV === true;

/** Firefox build (`-b firefox`). */
export const IS_FIREFOX: boolean = import.meta.env.FIREFOX === true;

/** The website's origin. Only it may send `ExternalMessage`s (mirrors `externally_connectable`). */
export const SITE_ORIGIN: string = resolveSiteUrl(import.meta.env.WXT_SITE_URL, IS_DEV_BUILD);
