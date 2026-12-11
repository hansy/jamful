/**
 * Build-time flags. These are replaced with literals by Vite, so code guarded
 * by them is removed from builds where they are false.
 */

/** `WXT_E2E=1` build (see README "E2E build mode"). Never set for store builds. */
export const IS_E2E_BUILD: boolean = import.meta.env.WXT_E2E === "1";

/** Development build (`wxt` dev server or a `--mode development` build). */
export const IS_DEV_BUILD: boolean = import.meta.env.DEV === true;

/** Firefox build (`-b firefox`). */
export const IS_FIREFOX: boolean = import.meta.env.FIREFOX === true;

/** Website origins allowed to send `ExternalMessage`s (mirrors `externally_connectable`). */
export const EXTERNAL_ORIGINS: readonly string[] = IS_DEV_BUILD
  ? ["https://jamful.social", "https://jamful.localhost"]
  : ["https://jamful.social"];
