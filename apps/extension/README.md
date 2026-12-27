# Jamful extension

## Local API

From the repo root, start the Worker API with:

```bash
bun run dev:worker
```

This bootstraps local Worker dev (see `apps/worker`) and serves the API through Portless
at **`https://api.jamful.localhost`**. To try friends and squads alone, use the
seed and bot scripts in `apps/worker/README.md`.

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
strings shared from `packages/shared/src/index.ts`. `bun run assets:brand`
(repo root) writes the icons in `public/icon`, the website's favicon and social
image, the promo tiles in `store/` and the shared strings in `listing.json`.
Screenshots are made by hand.

## API base URL

Development defaults to `https://api.jamful.localhost`. To point dev at another API, create `apps/extension/.env.local` and set:

```bash
WXT_API_BASE_URL=https://api.jamful.social
```

Restart the WXT dev/build process after changing this value, then reload the unpacked extension in Chrome.

## Website URL

`WXT_SITE_URL` is where profiles, friend links and the last page of a sign-in are, and the only site
whose messages the extension answers. It defaults to `https://jamful.localhost` in development and
`https://jamful.social` in production.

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
| `permissions` | `storage`, `alarms`, `activeTab` | Saved games and settings; visits, the squad and unsent changes while the popup is closed; the page you clicked Jamful on. |
| `host_permissions` | none | The API accepts extension origins (CORS). |
| `optional_host_permissions` | none | Jamful never asks for a site. It knows the game in tabs it opened, and in a tab where its button was clicked. |
| `externally_connectable.matches` | the origin in `WXT_SITE_URL` | Friend links, profiles and the end of a sign-in (`ExternalMessage` in `packages/shared/src/social.ts`). Not supported by Firefox. |
| `commands._execute_action` | `Alt+Shift+J` | Opens the popup. |

None of these shows a warning at install. Never requested: `tabs`, `<all_urls>`, `scripting`,
`history`, `bookmarks`. WXT's dev server adds `tabs` and `scripting`; `wxt.config.ts` strips them.

Firefox asks for data consent (`lib/permissions.ts`) when signing up. Without `browsingActivity` no
visit is ever sent.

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
   can read the test tabs' addresses without a click on the button.
2. The popup accepts `?e2eTabId=<tabId>` and then treats that tab as the one under it. A test opens `chrome-extension://<id>/popup.html?e2eTabId=<id>` as a normal tab
   (no `activeTab` grant), so the target tab must be on localhost/127.0.0.1. Covers are not captured
   in this mode (`captureVisibleTab` needs an `activeTab` grant); saved games fall back to the favicon.

Every E2E path is behind `IS_E2E_BUILD` (`lib/build-flags.ts`, a build-time literal), so it is
removed from normal builds (`grep -r e2eTabId .output/chrome-mv3` finds nothing).

Getting the extension id and a tab id in Playwright: `context.serviceWorkers()[0].url()` gives
`chrome-extension://<id>/background.js`; `sw.evaluate(() => chrome.tabs.query({}))` lists tabs
(URLs are visible for localhost tabs because of the required host permission).

## How it works

- **The background (`entrypoints/background.ts`, `lib/background/*`) is the only writer of extension
  storage.** Pages read it through `lib/stores.ts` / `lib/hooks.ts` and change it through
  `lib/client.ts`.
- **Which game a tab is on** (`tabs.ts`): a readable address that matches a saved game, or
  a tab Jamful itself sent to a game. Browsers hide the address of the latter, so leaving is
  inferred from what they do report. Measured: Safari's engine reports it exactly; Chrome sometimes
  reports a reload the same way, which ends the visit until Jamful is clicked again.
- **Visits** (`visit.ts`): play time is counted on this browser, account or not. Only when signed up,
  not Hidden and on a game they curated is the game also sent: nothing for the first half minute, then one request, a
  renewal every 10 minutes, and one on leaving, which is sent again until it gets through. A minute in another
  tab does not end it.
- **Random game** (`go.ts`, `packages/extension-core/src/random.ts`): picked on the device from a
  batch the server sends, leaving out the last ones seen. It replaces the page only if that is already a game or an empty tab.
  Chrome hides its own pages, the new tab page included, so from there a new tab opens.
- **Saved games** (`likes.ts`; "likes" in code): in `storage.local`, captured covers in IndexedDB.
  Games Jamful knows use the covers hosted on the website.
- **Saved games in the account** (`saved.ts`): saves and removals are written together with an outbox,
  which is sent at once or, when that fails, by the next alarm. The account's list wins, except for
  what is still in the outbox. Another account signing in on this browser gets only games no account
  has had yet.
- **Squads** (`squad.ts`): the server holds the squad, and every answer is the whole of it. The popup
  asks every two seconds, an alarm every half minute. When `moves` goes up the squad's game opens,
  once: `followedMove` is stored before going.
- **The alarm** (`chores.ts`): every half minute in a squad, every minute on a game or with something
  unsent, every five minutes otherwise to notice squad invites. None signed out, or with no friends and
  nothing to send.
- **Avatar** (`avatar.ts`): made on install. Signing in takes the account's, or sends this one if it
  has none.
- **Accounts** (`account.ts`, `oauth.ts`): an emailed code, Google, X or Bluesky. The website hands a
  finished sign-in over by message; without that, opening the popup on its last page finishes it. A
  friend link accepted while signed out is kept, and signing up adds the friend.
- **Friends and following** (`social.ts`): fetched when a page that shows them opens.

`permissions.request` only works synchronously inside a click, so call `startSignIn` and
`startOAuth` first thing in the handler, with no `await` before them.

## Checks

```bash
bunx tsc -p packages/extension-core/tsconfig.json
bunx tsc -p packages/extension-api/tsconfig.json
bunx tsc --noEmit -p apps/extension/tsconfig.json
```

This repo keeps no unit tests and no UI or copy tests. The server is covered by `apps/worker/test`, and what
each store build asks for by `e2e/`.
