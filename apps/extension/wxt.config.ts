import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";
import { loadEnv } from "vite";
import { PRODUCT_METADATA } from "@jamful/shared";
import { apiHostPermissionPattern, normalizeApiBase } from "./lib/api-base";

const extensionRoot = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(extensionRoot, "..", "..");

/**
 * `WXT_E2E=1` (env or env file) builds the automation-only variant described in
 * README "E2E build mode". Never set it for production or store builds.
 */
function isE2E(mode: string): boolean {
  const env = loadEnv(mode, extensionRoot, ["WXT_"]);
  return (process.env.WXT_E2E ?? env.WXT_E2E) === "1";
}

function loadApiBase(mode: string): string {
  const env = loadEnv(mode, extensionRoot, ["WXT_"]);
  return normalizeApiBase(env.WXT_API_BASE_URL, {
    mode: mode === "production" ? "production" : "development",
  });
}

const LOCAL_GAME_HOSTS = ["http://localhost/*", "http://127.0.0.1/*"];

/**
 * Pin `vite` to 6.x in package.json — Vite 8 + Rolldown can throw `Missing field moduleType` in dev
 * (`builtin:vite-react-refresh-wrapper`) even with HMR off.
 *
 * `server.hmr: false` — reload the unpacked extension in Chrome after edits.
 */
export default defineConfig({
  modules: ["@wxt-dev/module-react"],
  /**
   * MV3 everywhere, Firefox included (WXT defaults Firefox to MV2). Social v2
   * needs `optional_host_permissions` and `_execute_action`, which are MV3 keys;
   * Firefox supports both from 128, below our `strict_min_version` of 140.
   */
  manifestVersion: 3,
  react: {
    vite: {
      disableOxcRecommendation: true,
    },
  },
  /** Never auto-open a browser; load unpacked from `.output/chrome-mv3-dev` yourself (see README). */
  webExt: {
    disabled: true,
  },
  /** E2E builds go to their own folder (e.g. `.output/chrome-mv3-e2e`) so they never mix with store builds. */
  outDirTemplate: process.env.WXT_E2E === "1" ? "{{browser}}-mv{{manifestVersion}}-e2e" : undefined,
  hooks: {
    /**
     * WXT's dev server adds `tabs` and `scripting` (used only to hot-reload
     * content scripts, which Jamful has none of). Strip them so dev builds have
     * the same privacy-relevant permission set as production (no `tabs`).
     */
    "build:manifestGenerated": (_wxt, manifest) => {
      if (manifest.permissions) {
        manifest.permissions = manifest.permissions.filter((p) => p !== "tabs" && p !== "scripting");
      }
    },
  },
  manifest: (env) => {
    const apiBase = loadApiBase(env.mode);
    const dev = env.mode !== "production";
    const e2e = isE2E(env.mode);
    if (e2e && env.mode === "production") {
      throw new Error("WXT_E2E=1 must not be combined with a production build. Use `bun run build:e2e`.");
    }

    // Deduped: an E2E build pointed at e.g. http://127.0.0.1:8787 would otherwise list 127.0.0.1 twice.
    const hostPermissions = [...new Set([apiHostPermissionPattern(apiBase), ...(e2e ? LOCAL_GAME_HOSTS : [])])];
    const optionalHostPermissions = ["https://*/*", ...(dev && !e2e ? LOCAL_GAME_HOSTS : [])];

    const manifest = {
      name: PRODUCT_METADATA.name,
      short_name: PRODUCT_METADATA.shortName,
      description: PRODUCT_METADATA.chromeStoreSummary,
      action: {
        default_title: PRODUCT_METADATA.name,
        // Grey until the background paints it: colour means the page is a liked game.
        default_icon: {
          "16": "icon/idle-16.png",
          "24": "icon/idle-24.png",
          "32": "icon/idle-32.png",
        },
      },
      icons: {
        "16": "icon/16.png",
        "24": "icon/24.png",
        "32": "icon/32.png",
        "48": "icon/48.png",
        "96": "icon/96.png",
        "128": "icon/128.png",
      },
      // No `tabs`, `<all_urls>`, `scripting`, `history` or `bookmarks` (spec section 2).
      permissions: ["storage", "alarms", "activeTab", "identity"],
      host_permissions: hostPermissions,
      optional_host_permissions: optionalHostPermissions,
      commands: {
        _execute_action: {
          suggested_key: { default: "Alt+Shift+J", mac: "Alt+Shift+J" },
          description: "Open Jamful (like the current game)",
        },
      },
    };

    if (env.browser === "firefox") {
      // Firefox does not support `externally_connectable` (website invite
      // acceptance falls back to the install/open-extension path there).
      return {
        ...manifest,
        browser_specific_settings: {
          gecko: {
            id: "extension@jamful.social",
            strict_min_version: "140.0",
            // Nothing is collected until the user uses friends features; then the
            // extension asks for these at runtime (lib/permissions.ts requestSocialConsent).
            // Anonymous daily usage reports are sent only once "browsingActivity" is
            // granted that way (lib/background/usage.ts); they are never asked for on their own.
            data_collection_permissions: {
              required: ["none"],
              optional: ["authenticationInfo", "personallyIdentifyingInfo", "browsingActivity", "personalCommunications"],
            },
          },
          gecko_android: {
            strict_min_version: "142.0",
          },
        },
      };
    }

    return {
      ...manifest,
      externally_connectable: {
        matches: dev
          ? [`${PRODUCT_METADATA.siteUrl}/*`, "https://jamful.localhost/*"]
          : [`${PRODUCT_METADATA.siteUrl}/*`],
      },
    };
  },
  vite: () => ({
    plugins: [tailwindcss()],
    server: { hmr: false, fs: { allow: [repoRoot] } },
  }),
});
