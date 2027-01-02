import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import tailwindcss from "@tailwindcss/vite";
import { defineConfig } from "wxt";
import { loadEnv } from "vite";
import { PRODUCT_METADATA } from "@jamful/shared";
import { normalizeApiBase } from "./lib/api-base";
import { resolveSiteUrl } from "./lib/site-url";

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

/** Every page of the website. Match patterns leave the port out, which means any port. */
function sitePattern(mode: string): string {
  const env = loadEnv(mode, extensionRoot, ["WXT_"]);
  const url = new URL(resolveSiteUrl(process.env.WXT_SITE_URL ?? env.WXT_SITE_URL, mode !== "production"));
  return `${url.protocol}//${url.hostname}/*`;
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
   * needs `_execute_action`, which is an MV3 key;
   * Firefox supports it from 128, below our `strict_min_version` of 140.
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
  /** `scripts/zip-firefox.ts` packs the sources, which reach beyond this folder. */
  zip: { zipSources: false },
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
    loadApiBase(env.mode); // fails the build on a bad address
    const e2e = isE2E(env.mode);
    if (e2e && env.mode === "production") {
      throw new Error("WXT_E2E=1 must not be combined with a production build. Use `bun run build:e2e`.");
    }

    const manifest = {
      name: PRODUCT_METADATA.name,
      short_name: PRODUCT_METADATA.shortName,
      description: PRODUCT_METADATA.chromeStoreSummary,
      action: {
        default_title: PRODUCT_METADATA.name,
        default_icon: { "16": "icon/idle-16.png", "24": "icon/idle-24.png", "32": "icon/idle-32.png" },
      },
      icons: {
        "16": "icon/16.png",
        "24": "icon/24.png",
        "32": "icon/32.png",
        "48": "icon/48.png",
        "96": "icon/96.png",
        "128": "icon/128.png",
      },
      // Nothing here makes the browser show a warning. No access to any site, now or later, not even to
      // Jamful's own server, which accepts requests from the extension (CORS).
      permissions: ["storage", "alarms", "activeTab"],
      ...(e2e ? { host_permissions: LOCAL_GAME_HOSTS } : {}),
      commands: {
        _execute_action: {
          suggested_key: { default: "Alt+Shift+J", mac: "Alt+Shift+J" },
          description: "Open Jamful",
        },
      },
    };

    if (env.browser === "firefox") {
      // Firefox does not support `externally_connectable`, so the website cannot reach the extension there.
      return {
        ...manifest,
        browser_specific_settings: {
          gecko: {
            id: "extension@jamful.social",
            strict_min_version: "140.0",
            // Nothing is collected until something needs an account; then the extension asks
            // for these at runtime (lib/permissions.ts requestSocialConsent).
            // Usage stats need "technicalAndInteraction" and "browsingActivity", asked for when
            // they are turned on (requestStatsConsent).
            data_collection_permissions: {
              required: ["none"],
              optional: ["authenticationInfo", "personallyIdentifyingInfo", "browsingActivity", "technicalAndInteraction"],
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
      externally_connectable: { matches: [sitePattern(env.mode)] },
    };
  },
  vite: () => ({
    plugins: [tailwindcss()],
    server: { hmr: false, fs: { allow: [repoRoot] } },
  }),
});
