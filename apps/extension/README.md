# Jamful extension

## Run it in Chrome

1. From the repo root, start the server with `bun run dev:worker` and the extension with `bun run dev:extension`. To try
   friends and squads alone, use the seed and bot scripts in `apps/worker/README.md`.
2. In `chrome://extensions`, turn on Developer mode, click Load unpacked and pick
   `apps/extension/.output/chrome-mv3-dev`.
3. After a change, click Reload on the Jamful card there.

## Settings

| Variable | In development | In production |
|---|---|---|
| `WXT_API_BASE_URL` | `https://api.jamful.localhost` | Has to be set to a public `https://` address, or the build fails |
| `WXT_SITE_URL` | `https://jamful.localhost` | `https://jamful.social` |
| `WXT_POSTHOG_KEY` | nothing goes to PostHog | the same, until it is set |
| `WXT_POSTHOG_HOST` | `https://us.i.posthog.com` | the same |

`WXT_SITE_URL` is where profiles and the last page of a sign-in are, and the only site whose messages the extension
answers. Set them in `.env.local` or `.env.production` (see the `.example` files), then build again.

Store builds are in the root `README.md`. All are Manifest V3. This package stays on Vite 6.

## Permissions

| Key | Value | Why |
|---|---|---|
| `permissions` | `storage`, `alarms`, `activeTab` | Saved games and settings; visits, the squad and unsent changes while the popup is closed; the page you clicked Jamful on. |
| `host_permissions` | none | The API accepts extension origins (CORS). |
| `optional_host_permissions` | none | Jamful never asks for a site. It knows the game in tabs it opened, and in a tab where its button was clicked. |
| `externally_connectable.matches` | the origin in `WXT_SITE_URL` | Profiles and the end of a sign-in (`ExternalMessage` in `packages/shared/src/social.ts`). Not supported by Firefox. |
| `commands._execute_action` | `Alt+Shift+J` | Opens the popup. |

None of these shows a warning at install. Never requested: `tabs`, `<all_urls>`, `scripting`,
`history`, `bookmarks`. WXT's dev server adds `tabs` and `scripting`; `wxt.config.ts` strips them.

Firefox asks for data consent (`lib/permissions.ts`) before the first thing that needs an account, and when usage stats are turned on. Without `browsingActivity` no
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
- **Visits** (`visit.ts`): play time is counted on this browser, account or not. Only with an account,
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
  has had yet. An anonymous account only hears of curated games, through an outbox of its own.
- **Squads** (`squad.ts`): the server holds the squad, and every answer is the whole of it. The popup
  asks every two seconds, an alarm every half minute. When `moves` goes up the squad's game opens,
  once: `followedMove` is stored before going.
- **The alarm** (`chores.ts`): every half minute in a squad, every minute on a game or with something
  unsent, every five minutes otherwise to notice squad invites. None signed out, or with no friends and
  nothing to send.
- **Avatar** (`avatar.ts`): made on install. Signing in takes the account's, or sends this one if it
  has none.
- **Accounts** (`account.ts`, `oauth.ts`): `ensureAccount` makes an anonymous one the first time the server is
  needed. A Jamful account takes an emailed code, Google, X or Bluesky. The website hands a
  finished sign-in over by message; without that, opening the popup on its last page finishes it.
- **Usage stats** (`stats.ts`): only after a yes on the welcome screen. Actions are recorded in `router.ts` once they
  have worked, or by a page with `note`. What is sent is in `docs/API.md` 3.8 and on the privacy page; keep all three
  the same.
- **Friends and following** (`social.ts`): fetched when a page that shows them opens.

`permissions.request` only works synchronously inside a click, so call `startSignIn`,
`startOAuth`, `curate` and `allowSharing` (before Add friends) first thing in the handler, with no `await` before them.
