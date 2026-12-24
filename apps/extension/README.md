# Jamful extension

## Local API

From the repo root, start the Worker API with:

```bash
bun run dev:worker
```

This bootstraps local Worker dev (see `apps/worker`) and serves the API through Portless
at **`https://api.jamful.localhost`**. 

## Load unpacked in Chrome (dev)

1. Optional: override the Jamful API URL for the extension build:

   ```bash
   cp apps/extension/.env.example apps/extension/.env.local
   ```

   If no env file is present, the extension uses the local-dev default `https://api.jamful.localhost`.

2. From the repo root (or `apps/extension`), start the dev build:

   ```bash
   bun run dev
   ```

   Leave this running. It writes the extension to **`apps/extension/.output/chrome-mv3-dev`** (path relative to the monorepo root).

3. Open **Google Chrome**.

4. Go to **`chrome://extensions`**.

5. Turn on **Developer mode** (top right).

6. Click **Load unpacked**.

7. Choose this folder (use the real path on your machine):

   **`/Users/hansy/projects/jamful/apps/extension/.output/chrome-mv3-dev`**

   On your machine, replace the prefix with wherever you cloned the repo; the important part is **`.output/chrome-mv3-dev`** inside **`apps/extension`**.

8. After you change extension code and WXT rebuilds, open **`chrome://extensions`** again and click **Reload** on the Jamful card.

Production builds use **`bun run build`** and output **`apps/extension/.output/chrome-mv3`** (no `-dev`).
Firefox builds (`bun run build:firefox`) are Manifest V3 too and output `.output/firefox-mv3`.

Chrome Web Store upload zips can be built from the repo root with:

```bash
WXT_API_BASE_URL=https://api.jamful.social bun run zip:extension
```

Firefox Add-ons upload zips can be built with:

```bash
WXT_API_BASE_URL=https://api.jamful.social bun run zip:extension:firefox
```

WXT can also build the Safari web extension files:

```bash
WXT_API_BASE_URL=https://api.jamful.social bun run build:extension:safari
```

Safari still requires an Xcode Safari Web Extension app wrapper and App Store
Connect submission. The WXT output is the web extension source used by that
Apple packaging flow, not the final App Store upload.

**Vite:** this package pins **`vite@^6.3.4`** so dev uses Vite 6.

## Chrome Web Store assets

Store copy lives in `apps/extension/store/listing.json`, with product-level
strings shared from `packages/shared/src/index.ts`. Brand and store images are
generated from the same source artwork:

```bash
bun run assets:brand
```

That command refreshes the extension icons in `apps/extension/public/icon`, the
website favicon and social image in `apps/website/public`, and Chrome Store
draft assets in `apps/extension/store`.

## API base URL

Development defaults to `https://api.jamful.localhost`. To point dev at another API, create `apps/extension/.env.local` and set:

```bash
WXT_API_BASE_URL=https://api.jamful.social
```

Restart the WXT dev/build process after changing this value, then reload the unpacked extension in Chrome.

If you later add a local website app outside this extension workspace, use the same hostname pattern there too, for example `portless website.jamful <site-dev-command>`.

## Production builds

Production builds now fail closed unless `WXT_API_BASE_URL` is explicitly set to a non-local `https://` origin.

Use one of these paths:

```bash
cp apps/extension/.env.production.example apps/extension/.env.production
```

Then set:

```bash
WXT_API_BASE_URL=https://api.jamful.social
```

Or inject it directly in CI:

```bash
WXT_API_BASE_URL=https://api.jamful.social bun run build:extension
```

`http://`, `localhost`, `127.0.0.1`, and `*.localhost` are rejected for production builds.


## Permissions

| Key | Value | Why |
|---|---|---|
| `permissions` | `storage`, `alarms`, `activeTab`, `sidePanel` (Chrome only) | Likes and settings; starting, renewing and ending a visit; the page you clicked Jamful on; the optional panel. |
| `host_permissions` | none | The API accepts extension origins (CORS). |
| `optional_host_permissions` | `https://*/*` (+ localhost in dev builds) | Asked for one site at a time, when someone signed in likes a game, so friends can see them there when they return on their own. Refusing keeps the like. |
| `externally_connectable.matches` | `https://jamful.social/*` (+ `https://jamful.localhost/*` in dev builds) | The website's `/add/$code` page. Not supported by Firefox. |
| `commands._execute_action` | `Alt+Shift+J` | Opens the popup. |

None of these shows a warning at install. Never requested: `tabs`, `<all_urls>`, `scripting`,
`history`, `bookmarks`. WXT's dev server adds `tabs` and `scripting`; `wxt.config.ts` strips them.

Firefox asks for data consent (`lib/permissions.ts`) the first time someone uses Next, and again
when signing up if it was refused. Without `browsingActivity` no visit is ever sent.

## E2E build mode

```bash
bun run build:e2e          # .output/chrome-mv3-e2e
bun run build:e2e:firefox  # .output/firefox-mv3-e2e
```

`WXT_E2E=1` is set only by these scripts (never in `.env*` files used for store builds). The
build runs in development mode (it targets `https://api.jamful.localhost` or `WXT_API_BASE_URL`
from `.env.local`), and `wxt.config.ts` refuses to combine `WXT_E2E=1` with a production build.
It differs from a dev build in two ways:

1. `http://localhost/*` and `http://127.0.0.1/*` are **required** `host_permissions`, so automation
   never sees a permission dialog.
2. The popup accepts `?e2eTabId=<tabId>` and then treats that tab as the one it is beside. A test opens `chrome-extension://<id>/popup.html?e2eTabId=<id>` as a normal tab
   (no `activeTab` grant), so the target tab must be on localhost/127.0.0.1. Covers are not captured
   in this mode (`captureVisibleTab` needs an `activeTab` grant); likes fall back to the favicon.

Every E2E path is behind `IS_E2E_BUILD` (`lib/build-flags.ts`, a build-time literal), so it is
removed from normal builds (`grep -r e2eTabId .output/chrome-mv3` finds nothing).

Getting the extension id and a tab id in Playwright: `context.serviceWorkers()[0].url()` gives
`chrome-extension://<id>/background.js`; `sw.evaluate(() => chrome.tabs.query({}))` lists tabs
(URLs are visible for localhost tabs because of the required host permission).

## How it works

- **The background (`entrypoints/background.ts`, `lib/background/*`) is the only writer of extension
  storage.** Pages read it through `lib/stores.ts` / `lib/hooks.ts` and change it through
  `lib/client.ts`.
- **Which game a tab is on** (`tabs.ts`): a readable address that matches the registry or a like, or
  a tab Jamful itself sent to a game. Browsers hide the address of the latter, so leaving is
  inferred from what they do report. Measured: Safari's engine reports it exactly; Chrome sometimes
  reports a reload the same way, which ends the visit until Jamful is clicked again.
- **Visits** (`visit.ts`): nothing is sent for the first half minute, then one request, a renewal
  every 10 minutes, and one on leaving. A minute in another tab does not end it. No Jamful window
  has to be open. Hidden mode sends nothing.
- **Rooms** (`lib/room.ts`): an open popup or panel holds a WebSocket to the room of the game beside
  it, using the same visit id as the background, so a person counts once. Contract:
  `packages/shared/src/room.ts`.
- **Next** (`go.ts`, `packages/extension-core/src/next.ts`): picked on the device. Everyone's Next
  favours the same few games in the same half hour, so people meet. It replaces the page only if
  that is already a game or an empty tab. Chrome hides its own pages, the new tab page included, so
  from there a new tab opens and the popup is opened again beside it.
- **Likes** (`likes.ts`): in `storage.local`; captured covers in IndexedDB. Registry games use the
  covers hosted on the website.
- **Accounts** (`account.ts`): an emailed code signs up or in. An invite accepted while signed out is
  kept and accepted by signing up.
- **Friends** (`social.ts`): fetched when the popup or shelf opens. Nothing polls.
- **Muting** is kept on this browser and applies in every room.
- **Safari** has no side panel, so the popup does everything there. The panel page is left out of
  that build.

`permissions.request` only works synchronously inside a click, so call `goNext`, `likeHere`,
`openPanel` and `startSignIn` first thing in the handler, with no `await` before them.

## Checks

```bash
bunx tsc -p packages/extension-core/tsconfig.json
bunx tsc -p packages/extension-api/tsconfig.json
bunx tsc --noEmit -p apps/extension/tsconfig.json
```

This repo keeps no unit tests and no UI or copy tests. Behavior is covered by the backend API
tests in `apps/worker/test` and the API-level specs in `e2e/`.
