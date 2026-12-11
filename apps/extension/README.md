# Jamful extension

## Local API

From the repo root, start the Worker API with:

```bash
bun run dev:worker
```

This bootstraps local Worker dev (see `apps/worker`) and serves the API through Portless
at **`https://api.jamful.localhost`**. X linking additionally needs `X_CLIENT_ID` (and
`X_CLIENT_SECRET` if your X app requires it) in `apps/worker/.env.local`.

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

Restart the WXT dev/build process after changing this value, then reload the unpacked extension in Chrome. The configured API origin is also added to `host_permissions` during manifest generation.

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


## Permissions (Social v2)

| Key | Value | Why |
|---|---|---|
| `permissions` | `storage`, `alarms`, `activeTab`, `identity` | Likes/settings/caches; 60 s presence + feed timers; read the current page when the toolbar button or shortcut is used; X sign-in window. |
| `host_permissions` | the API origin only | `fetch` to the Jamful API. |
| `optional_host_permissions` | `https://*/*` (+ `http://localhost/*`, `http://127.0.0.1/*` in dev builds) | Requested one origin at a time (`https://game.example/*`) right after the user likes a game there, so play time can be counted, the anonymous daily usage report sent (`POST /v2/usage`) and presence shared. |
| `externally_connectable.matches` | `https://jamful.social/*` (+ `https://jamful.localhost/*` in dev builds) | The website's `/add/$code` page pings the extension and accepts invites. Chrome only; Firefox does not support the key. |
| `commands._execute_action` | `Alt+Shift+J` (⌥⇧J on macOS) | Opens the popup; like `activeTab` from a click, it grants access to the current page. |

Never requested: `tabs`, `<all_urls>`, `scripting`, `history`, `bookmarks`. WXT's dev server
normally adds `tabs` and `scripting` for content-script hot reload; `wxt.config.ts` strips them
(Jamful has no content scripts), so dev builds keep the production permission set. The dev server
does add `http://localhost/*` as a required host permission (it serves the pages), so in
`bun run dev` builds localhost games are always trackable.

Install warning in Chrome (checked with `chrome.management.getPermissionWarningsByManifest`):
production shows only *"Read and change your data on api.jamful.social"*, which v0.1.2 already
had. Optional host permissions show their prompt only when requested.

Firefox: `data_collection_permissions` is `required: ["none"]`,
`optional: ["authenticationInfo", "personallyIdentifyingInfo", "browsingActivity", "personalCommunications"]`.
Nothing is sent until the user takes a social action, and the UI requests that consent then
(`startSocial()` / `requestSocialConsent()`, which asks for all four at once and only prompts for
ones not yet granted). Presence is skipped without `browsingActivity`; feedback needs
`browsingActivity` and `personalCommunications`.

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
   never sees a permission dialog: liking a local game immediately has `trackingEnabled: true`, and
   play tracking and presence work for it.
2. Popup and library pages accept `?e2eTabId=<tabId>`: `getCurrentTab()` then reads that tab instead
   of the active tab. A test opens `chrome-extension://<id>/popup.html?e2eTabId=<id>` as a normal tab
   (no `activeTab` grant), so the target tab must be on localhost/127.0.0.1. Covers are not captured
   in this mode (`captureVisibleTab` needs an `activeTab` grant); likes fall back to the favicon.

Every E2E path is behind `IS_E2E_BUILD` (`lib/build-flags.ts`, a build-time literal), so it is
removed from normal builds (`grep -r e2eTabId .output/chrome-mv3` finds nothing).

Getting the extension id and a tab id in Playwright: `context.serviceWorkers()[0].url()` gives
`chrome-extension://<id>/background.js`; `sw.evaluate(() => chrome.tabs.query({}))` lists tabs
(URLs are visible for localhost tabs because of the required host permission).

## How it works

- **Background (`entrypoints/background.ts`, `lib/background/*`) is the only writer of extension
  storage.** Pages read storage through stores and change things by messaging the background.
  This keeps play-time updates, permission reconciliation and UI edits from overwriting each other,
  and lets long operations (liking with a permission prompt, X sign-in) finish even if the popup closes.
- **Likes** (`lib/background/likes.ts`): metadata in `storage.local` (`likes`), cover JPEGs (max
  480×300) in IndexedDB (`jamful` / `covers`). Liking uses the registry URL and name when the page
  matches a bundled registry game, otherwise origin + path. The cover comes from
  `tabs.captureVisibleTab` under the popup's `activeTab` grant; on failure the favicon is used.
  `permissions.onAdded/onRemoved` re-derive `trackingEnabled` for every like. Unliking deletes the
  cover and removes the origin permission when no other like uses it.
- **Play tracking** (`lib/background/tracker.ts`): on tab/window events and a 60 s alarm (only
  while playing), the focused window's active tab is matched against likes with
  `trackingEnabled: true` (same origin, path under the like, longest path wins). Without `tabs`,
  Chrome only exposes `tab.url` for granted origins, so detection only ever sees liked games.
  Incognito tabs are ignored. Time accrues in `totalPlayMs`, `playCount` bumps per session (returning
  within 5 min continues a session), gaps over 3 min (sleep) are not counted. Like v1, focus moving to
  another app (`WINDOW_ID_NONE`) does not stop tracking.
- **Presence**: only with an account, not invisible, `sharePresence` on, (Firefox) consent given:
  `POST /v2/presence/heartbeat { url: like.url, title: like.title }` immediately and every ~60 s,
  `POST /v2/presence/stop` on leave/unlike/switch-off. The URL sent is the like's normalized URL
  (origin + path, never query or hash), not the deeper page URL.
- **Account**: none exists until the first social action. `ensureAccount()` calls
  `POST /v2/auth/anonymous` once (single-flight) and stores the token under `accessToken` — the v1
  key, so v1 installs keep their account; their cached `Me` is fetched from `/v2/me` on next start.
  A 401 clears the token and sets `account.sessionExpired` (show "Recover an existing account").
  `GET /v2/me` runs on start (if older than 6 h) and every 6 h; a `X-Jamful-Access-Token` response
  header replaces the stored token, so active sessions do not expire.
- **Feed** (`lib/background/feed.ts`): `GET /v2/feed` every 60 s while an account exists, cached as
  `FeedResponse`. The toolbar icon shows friends playing (count in the jar), a blue dot for pending
  friend requests, and a filled red jar while sharing presence. Without an account it shows the
  normal brand icon. The friends list is cached separately and refreshed on demand and when the
  pending count changes.
- **Website messages** (`lib/background/router.ts`): `runtime.onMessageExternal` accepts only
  senders whose origin is in `externally_connectable`. `jamful:ping` → `{ ok: true, version }`.
  `jamful:accept-invite` (code must match `[A-Za-z0-9_-]{1,128}`) → `ensureAccount()` →
  `POST /v2/invites/:code/accept` → `{ ok: true, friend }` or `{ ok: false, error: <code> }`, where
  `<code>` is an `ApiErrorCode` or `consent_required` / `network_error` / `timeout` /
  `not_configured` / `unknown_error` (never free text). Replies use `sendResponse` + `return true`.

## Interface for the UI

UI code (popup, `entrypoints/library/`, `components/`) should import only from:

- `lib/client.ts` — async actions (below)
- `lib/hooks.ts` / `lib/stores.ts` — live state
- `lib/bundled-games.ts`, `lib/covers.ts` (`getCoverObjectUrl`), `lib/user-facing-errors.ts`, `lib/state.ts` (types, `isSelfPresenceFresh`)
- `@jamful/extension-core` — pure helpers (`sortLikes`, `formatPlayTime`, `playUrlForEntry`,
  `validateCustomUsername`, `validateLookupUsername`, `normalizeEmailCode`, `isPlausibleEmail`, ...)
- `@jamful/shared` — API types (`Me`, `UserPreview`, `FeedEntryV2`, ...) and constants

Do not call `browser.storage`, `browser.tabs` or the API client directly; there is a function for
each need below. If you find a gap, add a function to `lib/client.ts` + a handler in
`lib/background/router.ts` rather than writing storage from a page.

### Errors

Every async function in `lib/client.ts` rejects with `JamfulClientError { code, message, status? }`.
`code` is an `ApiErrorCode` (from `social.ts`) or a `BackgroundErrorCode` (`lib/messages.ts`:
`no_account`, `consent_required`, `not_configured`, `network_error`, `timeout`, `tab_unavailable`,
`not_likeable`, `like_not_found`, `import_invalid`, `auth_cancelled`, `auth_failed`,
`email_flow_missing`, `invalid_request`, `unknown_error`). Show
`userFriendlyError(error, "fallback copy")`; branch on `errorCodeOf(error)` /
`error.code` when a specific code needs specific UI (e.g. `username_taken`, `user_not_found`,
`email_in_use`, `code_expired`). `messageForErrorCode(code)` returns default copy for a code.

### User-gesture rule (important)

`permissions.request` only works synchronously inside a click handler. These functions call it
before any `await`, so call them **first thing** in the handler and do not `await` anything before them:
`likeCurrentTab`, `requestTrackingPermission`, `requestSocialConsent`, `startSocial`.

```tsx
<button onClick={() => { likeCurrentTab(tab).then(onDone, onError); }}>Like</button>
```

In Chrome the popup may close when the permission dialog opens. The like is saved by the
background regardless, and `trackingEnabled` updates via `permissions.onAdded`, so the next popup
open shows the right state.

### Live state: stores and hooks

Stores implement `ReadableStore<T> = { subscribe(listener): unsubscribe; getSnapshot(): T; load(): Promise<T>; isLoaded(): boolean }`
(for `useSyncExternalStore`). Hooks in `lib/hooks.ts` wrap them:

| Hook | Store | Type | Notes |
|---|---|---|---|
| `useLikes()` | `likesStore` | `LikeRecord[]` | Most recently liked first. Sort with `sortLikes(likes, "recently_played" \| "most_played" \| "recently_liked" \| "title")` (pinned first). |
| `useAccount()` | `accountStore` | `AccountSnapshot` | `{ status: "none", me: null, sessionExpired }` or `{ status: "active", me: Me \| null }` (`me` can be null briefly after a v1 migration). |
| `useFeed()` | `feedStore` | `FeedCache` | `{ feed: FeedResponse \| null, fetchedAt, error }`. `feed.pending_requests` for badges. |
| `useFriends()` | `friendsStore` | `FriendsCache` | `{ data: FriendsResponse \| null, fetchedAt, error }`. Call `refreshFriends()` when the Friends view opens. |
| `useSelfPresence()` | `selfPresenceStore` | `SelfPresence` | `{ active, likeId, url, title, lastHeartbeatAt }`; use `isSelfPresenceFresh(p)` from `lib/state.ts`. |
| `usePlayState()` | `playStateStore` | `PlayState` | `current?.likeId` = game being played now (works without an account). |
| `useSettings()` | `settingsStore` | `{ invisible: boolean }` | |
| `useEmailFlow()` | `emailFlowStore` | `EmailFlow \| null` | `{ purpose: "verify" \| "recover", email, startedAt, expiresAt }`. Survives the popup closing; show the code step when non-null. |
| `useCurrentTab()` | — | `{ tab: CurrentTab \| null, like: LikeRecord \| null, reload() }` | Popup only. `tab` null while loading; `like` is live. |
| `useCoverUrl(coverId)` | — | `string \| null` | Object URL for a cover (cached per page). |
| `useFriendsWithPresence({ refreshOnMount? = true })` | `friendsStore` + `feedStore` | `FriendsWithPresence` | The popup's single friends list; see "Friends and feed". |
| `useStoreLoaded(store)` | — | `boolean` | Avoid flashing empty states before storage is read. |

`LikeRecord` (from `@jamful/extension-core`):
`{ id, url, origin, title, iconUrl: string|null, coverId: string|null, likedAt, lastPlayedAt: number|null, playCount, totalPlayMs, pinned, tags: string[], registryGameId: string|null, sharePresence, trackingEnabled }`.

### Current tab and liking (popup)

```ts
getCurrentTab(): Promise<CurrentTab>
type CurrentTab =
  | { status: "unavailable"; reason: "no-tab" | "unsupported" | "no-access" }
  | { status: "ready"; tab: TabSnapshot; likeUrl: string; title: string; iconUrl: string | null;
      registryGame: Game | null; canTrack: boolean; hasPermission: boolean };
likeForTab(tab: CurrentTab, likes: LikeRecord[]): LikeRecord | null
likeCurrentTab(tab: ReadyCurrentTab): Promise<{ like: LikeRecord; created: boolean; trackingEnabled: boolean }>
requestTrackingPermission(likeOrLikes: { url } | { url }[]): Promise<boolean>   // "Enable play tracking"
canTrackUrl(url: string): boolean      // tracking possible in this build (https; localhost in dev/E2E)
isToolbarPopup(): boolean              // popup document vs the same page opened as a tab (layout only)
```

- `unsupported`: `chrome://`, new tab, extension pages, `file:`, web stores. `no-access`: the popup
  was opened without a toolbar click/shortcut (no `activeTab` grant).
- `canTrack: false` (e.g. plain `http://` sites in production) means the game can be liked but
  tracking/presence are impossible: hide "Enable play tracking" and the share switch's effect.
- After liking, `like.trackingEnabled === false && canTrack` → show "Enable play tracking".

### Library

```ts
getLikes(): Promise<LikeRecord[]>
updateLike(id, patch: { title?, tags?, pinned?, sharePresence? }): Promise<LikeRecord>   // sanitized
unlike(id): Promise<RemovedLike | null>        // RemovedLike = { record, cover: dataUrl | null }
restoreLike(removed: RemovedLike): Promise<LikeRecord>   // undo; tracking re-derived
exportLikesJson({ includeCovers? = true }): Promise<string>
downloadLikesExport({ includeCovers? }): Promise<void>     // saves jamful-likes-YYYY-MM-DD.json
importLikes(jsonOrFile: string | Blob): Promise<{ added, merged, invalid, originsNeedingPermission: string[] }>
discoverGames(likes): Game[]           // lib/bundled-games.ts, registry games not yet liked
registryGameUrl(game): string          // URL to open for a Discover entry
formatPlayTime(ms): string             // @jamful/extension-core, e.g. "2h 5m"
openGame(url): Promise<void>           // cover click: focus a tab already on the game, else open a new tab
openUrl(url): Promise<void>            // new tab, http(s) only
openLibrary(): Promise<void>           // opens /library.html (the UI agent creates entrypoints/library/)
```

Undo: `unlike` releases the origin permission immediately if unused; after `restoreLike`, show
"Enable play tracking" if `trackingEnabled` came back false. After an import, offer
`requestTrackingPermission(importedLikes)` (one dialog for all) from a click.

### Account

```ts
startSocial(): Promise<Me>             // "Get started": consent (Firefox) + ensureAccount; call from click
ensureAccount(): Promise<Me>           // lazy anonymous account; idempotent
requestSocialConsent(): Promise<boolean>   // Firefox data consent; true on Chrome; call from click
refreshMe(): Promise<Me | null>
checkUsername(name): Promise<UsernameCheckResponse>    // validates locally first; debounce ~300 ms
claimUsername(name): Promise<Me>                       // needs me.can_customize_username
startEmailVerification(email): Promise<EmailFlow>
startEmailRecovery(email): Promise<EmailFlow>          // always "sent"; code only if an account matches
confirmEmailCode(code): Promise<{ me, switchedAccount }>   // for the pending flow (verify or recover)
cancelEmailFlow(): Promise<null>
linkX(): Promise<{ me, switchedAccount }>               // runs in background; popup may close
recoverWithX(): Promise<{ me, switchedAccount }>
setFriendRequestPolicy("anyone" | "invite_only"): Promise<Me>
setInvisible(boolean): Promise<null>
deleteAccount(): Promise<null>         // server delete; likes stay
signOut(): Promise<null>               // local only; warn: unverified accounts cannot be recovered
```

`switchedAccount: true` means the session now belongs to another account (recovery, or X already
linked elsewhere); say so in the UI. Recovering replaces the current session; warn first if the
current account is generated/unverified (`me.username_is_generated && !me.verified.email && !me.verified.x_username`).
Client-side checks for forms: `validateCustomUsername`, `validateLookupUsername`,
`isPlausibleEmail`, `normalizeEmailCode` (all in `@jamful/extension-core`).

### Friends and feed

```ts
refreshFeed({ force? }): Promise<FeedCache>     // call on popup open; deduped, 45 s min age unless force
refreshFriends(): Promise<FriendsCache>
sendFriendRequest(username): Promise<{ status: "sent" | "accepted" }>
acceptFriendRequest(userId) / declineFriendRequest(userId) / cancelFriendRequest(userId) / removeFriend(userId): Promise<null>
getBlocks(): Promise<BlocksResponse>; blockUser(userId); unblockUser(userId): Promise<null>
getMyInvite(): Promise<InviteResponse>; resetInvite(): Promise<InviteResponse>
playUrlForEntry(entry): string     // @jamful/extension-core: join_url ?? game.url, for the Play button
refreshSocial({ force? }): Promise<void>   // feed + friends in parallel; never rejects; no-op without account
useFriendsWithPresence({ refreshOnMount? }): {
  rows: { friend: UserPreview; playing: FeedEntryV2 | null }[];  // playing first, then the rest, each by username
  loaded: boolean;          // friends list fetched at least once
  error: string | null;     // friendsStore.error ?? feedStore.error
  refreshing: boolean;
  refresh(): Promise<void>;
}
mergeFriendsWithFeed(friends, entries): FriendWithPresence[]   // @jamful/extension-core, the same merge
```

The popup's one friends list comes from the two caches with no extra calls:
`useFriendsWithPresence()` merges `friendsStore` (every friend) with `feedStore` (who is playing),
puts playing friends on top with their `FeedEntryV2` (`playing.game.name`, Play →
`openUrl(playUrlForEntry(playing))`), and leaves the rest with `playing: null` (render greyed).
It calls `refreshSocial()` once on mount when an account exists. The feed also refreshes every 60 s
in the background, and the friends list is re-fetched automatically when the pending-request count
changes or a playing friend is missing from it. `rows` is empty without an account.

Friend mutations refresh `friendsStore` and the feed automatically. Friend actions need an
account; gate the Friends view on `useAccount().status === "active"` and show "Get started"
(`startSocial`) otherwise.

### Feedback

```ts
sendFeedback(url: string, text: string): Promise<void>
normalizeFeedbackText(text): string | null   // @jamful/extension-core: trimmed text, or null if empty / > FEEDBACK_MAX_LENGTH
FEEDBACK_MAX_LENGTH                          // @jamful/shared, 2000
```

Private feedback about a game for its developer (`POST /v2/feedback`). Pass the like's URL
(`like.url`); only origin + path is sent. It creates the anonymous account first if there is none.
On Firefox, call `requestSocialConsent()` synchronously in the click handler before it (same as
other social actions; Chrome needs nothing). Rejects with `JamfulClientError`: `invalid_request`
(URL not http(s) or text empty/too long; validate with `normalizeFeedbackText` first),
`rate_limited` (10 per hour), `consent_required`, `network_error`, `timeout`, `unauthorized`.
Show `userFriendlyError(err, "Couldn't send your feedback. Try again.")`.

```tsx
onClick={() => {
  void requestSocialConsent()
    .then(() => sendFeedback(like.url, text))
    .then(onSent, (err) => setError(userFriendlyError(err, "Couldn't send your feedback. Try again.")));
}}
```

### Storage keys (read-only for pages; `lib/storage-keys.ts`)

| Key | Type |
|---|---|
| `accessToken` | `string` (do not read from UI; use `accountStore`) |
| `account` | `{ me: Me \| null, sessionExpired: boolean, meFetchedAt: number \| null }` |
| `likes` | `{ version: 1, items: Record<id, LikeRecord> }` |
| `playState` | `PlayState` |
| `selfPresenceV2` | `SelfPresence` |
| `feedCacheV2` | `FeedCache` |
| `friendsCache` | `FriendsCache` |
| `presenceInvisible` | `boolean` |
| `emailFlow` | `EmailFlow \| null` |

IndexedDB: database `jamful`, store `covers`, key `coverId` → `{ blob, createdAt }`.
Removed v1 keys (deleted on start): `xUsername`, `xAvatarUrl`, `popupFeedCache`, `popupSelfPresence`.

### Background messages (`lib/messages.ts`)

All are `{ type, ...params }` → `BackgroundReply = { ok: true, data } | { ok: false, code, message, status? }`,
sent with `callBackground(type, params)` (the wrappers above do this):
`jamful:like-tab`, `jamful:unlike`, `jamful:restore-like`, `jamful:update-like`,
`jamful:import-likes`, `jamful:reconcile-permissions`, `jamful:ensure-account`, `jamful:refresh-me`,
`jamful:x-auth`, `jamful:email-start`, `jamful:email-confirm`, `jamful:email-cancel`,
`jamful:sign-out`, `jamful:delete-account`, `jamful:set-friend-policy`, `jamful:check-username`,
`jamful:claim-username`, `jamful:set-invisible`, `jamful:refresh-feed`, `jamful:refresh-friends`,
`jamful:send-friend-request`, `jamful:accept-friend-request`, `jamful:decline-friend-request`,
`jamful:cancel-friend-request`, `jamful:remove-friend`, `jamful:get-blocks`, `jamful:block-user`,
`jamful:unblock-user`, `jamful:send-feedback`, `jamful:get-invite`, `jamful:reset-invite`. Param and result types are in
the `BackgroundApi` map.

## Checks

```bash
bunx tsc -p packages/extension-core/tsconfig.json
bunx tsc -p packages/extension-api/tsconfig.json
bunx tsc --noEmit -p apps/extension/tsconfig.json
```

This repo keeps no unit tests and no UI or copy tests. Behavior is covered by the backend API
tests in `apps/worker/test` and the API-level specs in `e2e/`.
