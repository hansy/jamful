# Jamful Social v2 Build Spec

**`docs/DESIGN.md` is newer and wins** where the two disagree about what Jamful shows or does. This file
describes how the current extension was built, before that design.

This supersedes `docs/PRD.md` and `docs/MANUAL_SYNC_BACKEND_SPEC.md` wherever they conflict.
The API contract types live in `packages/shared/src/social.ts` and `room.ts`. Read those first.
Rooms (`room.ts`) replaced the friends-only heartbeat presence: see 3.6.

## 1. What we are building

Jamful becomes useful to one person with no account, and social on top of that.

1. **Shelf (no account, no server).** A user clicks the toolbar icon on any web game and likes it.
   Likes are stored locally and shown in a full-page library.
2. **Friends.** Unique usernames, friend requests that must be accepted, and personal invite links.
3. **Presence.** Friends see what liked game you are playing, with a "Play" link to it.

Decisions already made by the product owner (do not relitigate):

- No X follow-graph import, no Discord. AT Protocol was ruled out here at first and added on 2026-12-24:
  see `docs/ATPROTO.md`.
- The extension works immediately. A server account is created lazily at the first social action,
  with a generated username such as `swift-otter-482`.
- A custom username requires a verified email, **or** a linked Google, X or Bluesky account.
- Usernames are unique, with no numeric discriminator.
- Anyone can send anyone a friend request by exact username. The recipient must accept.
- "Join" is a plain link to the game URL for now, labeled **Play**. `join_url` exists in the
  contract but is always empty until a developer SDK exists.
- Privacy first: minimal permissions, minimal data to the server. Likes stay local until you sign up. After
  that they are also kept with your account (`docs/ATPROTO.md`).

## 2. Privacy rules (apply to every component)

- The extension must not request `tabs`, `<all_urls>`, `scripting`, `history`, or `bookmarks`.
- Likes, covers, tags, titles, pins, exact play times and counts, and last-played times never
  leave the browser. Play activity leaves only as the anonymous daily usage report (3.9).
- The usage report has no account, username, install or device identifier, is sent without the
  session token, is never finer than a day, and covers liked games only. Local and private network
  addresses are never sent. The server does not store the report or the IP address with the totals.
- The server receives a game URL as presence (room membership, signed in or not) and as reports.
  It is shown to friends only for a liked game.
- Presence URLs are stored as origin + path only. Query strings and hashes are dropped server side
  and should also be dropped client side before sending.
- Email addresses are never stored. Only `HMAC-SHA256(EMAIL_HASH_KEY, normalized_email)` is stored.
- No X refresh tokens are stored. X scopes are `users.read tweet.read` only.
- Friends see shared presence. People in the same room on a game see each other and its chat.
- There is no user directory, search, or browse. Lookup is by exact username only.

## 3. Backend (apps/worker)

All new routes live under `/v2`. Request and response bodies are the types in `social.ts`.
Errors are `ApiErrorResponse` with an `ApiErrorCode`. CORS must allow
`GET, POST, PUT, PATCH, DELETE, OPTIONS`.

### 3.1 Legacy v1 routes

Version 0.1.2 of the extension is live in the Chrome Web Store and calls the unversioned routes.
Keep those paths responding with valid, empty shapes so old installs do not throw:
`GET /feed` returns `[]`, `POST /presence/heartbeat` and `/presence/stop` return `{ ok: true }` and do
nothing, `GET /users/directory` returns `{ users: [] }`, `GET /games` keeps working,
follow routes return `{ ok: true }` and do nothing, `/graph/*` keeps its current behavior,
`/auth/x/*` (v1) keeps issuing a session in the old response shape without storing a refresh token.
`GET /health` stays.

### 3.2 Sessions

JWT (existing `auth-jwt.ts`) with `sub` = user id. `xid` becomes optional. 30-day expiry, and
`GET /v2/me` should return a refreshed token header or the client simply re-authenticates; pick the
simpler one and document it.

| Route | Auth | Behavior |
|---|---|---|
| `POST /v2/auth/anonymous` | none | Create a user with a generated username. Returns `SessionResponse`. Rate limit per IP. |
| `GET /v2/me` | yes | Returns `Me`. |
| `PATCH /v2/me/settings` | yes | Body `{ friend_requests }`. Returns `Me`. |
| `DELETE /v2/me` | yes | Deletes the account and everything attached to it. |
| `POST /v2/auth/x/authorize-url` | none | As v1, with scopes `users.read tweet.read`. |
| `POST /v2/auth/x/token` | optional | See below. Returns `SessionResponse`. |

X token exchange rules:
- If the X account is already linked to user U, return a session for U (this is sign-in and recovery).
- Else if the caller is authenticated, link X to the caller (sets avatar from X if the user has none).
- Else create a new user linked to X, with a generated username.
- Never store X access or refresh tokens.

### 3.3 Email verification and recovery (6-digit codes, no links)

| Route | Auth | Behavior |
|---|---|---|
| `POST /v2/me/email/start` | yes | Body `{ email }`. Sends a code. `email_in_use` if the hash belongs to another account. |
| `POST /v2/me/email/verify` | yes | Body `{ email, code }`. Stores the email hash. Returns `Me`. |
| `POST /v2/auth/email/start` | none | Body `{ email }`. Always sends a code and returns `{ ok: true }`. |
| `POST /v2/auth/email/verify` | none | Body `{ email, code }`. Returns `SessionResponse` for the account with that email, creating a verified one if none. |

- Normalize email with trim + lowercase. Codes expire after `EMAIL_CODE_TTL_MS`, allow
  `EMAIL_CODE_MAX_ATTEMPTS`, are stored hashed, and are single use. Rate limit sends per email hash and per IP.
- Production sending uses Cloudflare Email Service (load the `cloudflare-email-service` skill and
  follow current docs). Sender domain is `jamful.social`.
- Dev mode: when the var `EMAIL_DEV_OUTBOX=1` is set (only ever in `.env.local`, written by
  `scripts/dev-setup.ts`), do not send. Store the plaintext code in a dev table and expose
  `GET /v2/dev/outbox?email=` returning `{ code }`. That route must return 404 when the var is unset.
  It must be impossible to enable in production config.

### 3.4 Usernames

- Generated: `adjective-noun-NNN` (matches `GENERATED_USERNAME_PATTERN`). Retry on collision.
- Custom: matches `CUSTOM_USERNAME_PATTERN`, stored with a lowercased `username_norm` under a unique
  index, not in the reserved list (`jamful`, `admin`, `support`, `official`, `mod`, `moderator`,
  `staff`, `help`, `system`, `root`, `null`, `undefined`, `me`, `you`, `everyone`, `here` and close
  variants). The unique index settles races.
- Renaming requires `can_customize_username`, is limited to once per `USERNAME_RENAME_COOLDOWN_MS`,
  and puts the old custom name on hold for `USERNAME_HOLD_MS` (the same user may take it back).

| Route | Auth | Behavior |
|---|---|---|
| `GET /v2/usernames/check?name=` | yes | `UsernameCheckResponse`. Rate limited. |
| `PUT /v2/me/username` | yes | Body `{ username }`. Returns `Me`. |

### 3.5 Friends, blocks, invites

| Route | Auth | Behavior |
|---|---|---|
| `GET /v2/friends` | yes | `FriendsResponse`. |
| `POST /v2/friends/requests` | yes | Body `{ username }`. `SendFriendRequestResponse`. |
| `POST /v2/friends/requests/:userId/accept` | yes | Creates both friendship rows, deletes the request. |
| `POST /v2/friends/requests/:userId/decline` | yes | Deletes silently. The sender is not told. |
| `DELETE /v2/friends/requests/:userId` | yes | Cancel an outgoing request. |
| `DELETE /v2/friends/:userId` | yes | Unfriend (both rows). |
| `GET /v2/blocks` | yes | `BlocksResponse`. |
| `POST /v2/blocks` | yes | Body `{ user_id }`. Also removes friendship and pending requests both ways. |
| `DELETE /v2/blocks/:userId` | yes | Unblock. |
| `GET /v2/invites/mine` | yes | `InviteResponse`. Creates a link if none is live. |
| `POST /v2/invites/reset` | yes | Invalidates the old code and returns a new `InviteResponse`. |
| `GET /v2/invites/:code` | none | `InvitePreviewResponse` or `invite_not_found`. |
| `POST /v2/invites/:code/accept` | yes | `AcceptInviteResponse`. Friendship without an accept step. |

Rules:
- Lookup is exact, case-insensitive username. Unknown name returns `user_not_found`.
- If the target has blocked the sender, or the target's policy is `invite_only`, respond
  `{ status: "sent" }` and store nothing, so blocks and settings are not revealed.
- Crossed requests auto-accept and return `{ status: "accepted" }`.
- Enforce `MAX_PENDING_OUTGOING_REQUESTS` and `MAX_FRIEND_REQUESTS_PER_HOUR`.
- Invite codes are at least 16 random base62 characters, reusable, and expire after `INVITE_TTL_MS`.
  Accepting your own invite returns `cannot_add_self`. Accepting when blocked either way returns
  `invite_not_found`. Accepting when already friends succeeds idempotently.
- Invite URL is `${SITE_URL}/add/${code}`, with `SITE_URL` a var (`https://jamful.social` in
  production, `https://jamful.localhost` in dev).

### 3.6 Presence, rooms and feed

| Route | Auth | Behavior |
|---|---|---|
| `POST /v2/presence` | optional | Body `PresenceRequest`. Starts or renews a lease. |
| `POST /v2/presence/stop` | optional | Body `PresenceStopRequest`. Ends it. |
| `GET /v2/room?url=` | optional | WebSocket. Credentials as subprotocols, see `room.ts`. |
| `POST /v2/reports` | yes | Body `ReportRequest`. |
| `GET /v2/feed` | yes | `FeedResponse`: friends currently sharing plus the pending request count. |

- Validate `url`: `https:` on a public host only, except `http://localhost` and `http://127.0.0.1`
  when `ALLOW_INSECURE_GAME_URLS=1` is set (dev only). Normalize to origin + path, max 512 chars.
- One `RoomDO` per game splits visitors into rooms of `ROOM_SIZE`. Signed-out people are counted
  and can read. Posting needs a verified email or linked X. Links are refused.
- Signed in with `share: true`, the worker upserts `presence_current` (`session_id` = `sid`).
  The feed ignores rows older than `PRESENCE_LEASE_MS`,
  and returns a hash of the `sid` as `session_id`, never the `sid`.
- Feed game name: registry match (longest URL prefix) gives the registry name and icon, otherwise
  the title, otherwise the hostname.
- The feed reads from a `friendships` table (one row per direction).

### 3.7 Data model and migration

New migration `0002_social_v2.sql`. Production has real users, so preserve them:

- `users`: `x_user_id`, `x_username` become nullable (`x_user_id` stays unique when present). Add
  `username`, `username_norm` (unique), `username_is_generated`, `username_changed_at`,
  `email_hash` (unique when present), `friend_request_policy`, nullable `avatar_url`.
- Existing users get `username` = their X handle when it fits the custom rules and is free,
  otherwise a deterministic generated-style name. They count as verified through X.
- `jamful_follow_edges`: mutual pairs become `friendships`; one-way edges become pending
  `friend_requests` from follower to followee.
- New tables: `friendships`, `friend_requests`, `blocks`, `invites`, `email_codes`,
  `username_holds`, a rate-limit table (or use the Workers rate limiting binding), dev outbox.
- Drop `oauth_credentials`, `graph_sync_runs`, the graph-sync queue binding and code, the
  `X_REFRESH_TOKEN_ENC_*` vars, `follows.read` and `offline.access` scopes.
- `presence_current` stores the normalized URL, title, and `join_url`.
- SQLite cannot alter constraints in place, so `users` must be rebuilt. Get foreign keys right and
  test the migration against a database seeded with v1 rows.

### 3.8 Backend tests

Add `vitest` with `@cloudflare/vitest-pool-workers` (follow current Cloudflare docs) and cover:
username rules and races, the friend request state machine (send, crossed, accept, decline, cancel,
block, invite_only, limits), invites (expiry, reset, self, blocked), email verify and recovery in
dev outbox mode, presence URL validation, feed visibility (friends only), the v1 stubs, and the
migration on seeded v1 data. Add a `test` script to the worker package.

### 3.9 Anonymous usage report

Contract: `UsageReportRequest` in `social.ts`.

- `POST /v2/usage`, no auth, returns `OkResponse`. Validate, add to per-game, per-day counters,
  discard the report. Nothing links a report to a user. The IP is used only for the rate limit, as a
  keyed hash held at most 2 days.
- Registry matches (longest URL prefix) count under the registry game, other addresses under the
  address. Totals for an address with few players are deleted after 45 days. Private and local
  addresses are dropped.
- Extension: once a day, one report for the previous UTC day, for liked games only. It holds play
  time and session buckets, liked or unliked that day, first-play and first-active-day flags,
  library and tracked-count buckets, browser family and version. No auth header, no identifiers.
- On by default, switchable in settings (off: nothing recorded or sent). Firefox sends only with
  the "browsing activity" data consent.
- Purpose: Discover ranking and, later, basic numbers for game developers. No third-party analytics.

## 4. Extension core (apps/extension except UI, packages/extension-core, packages/extension-api)

### 4.1 Manifest

- `permissions`: `storage`, `alarms`, `activeTab`, `identity`. Remove `tabs`.
- `optional_host_permissions`: `https://*/*` (plus `http://localhost/*` and `http://127.0.0.1/*` in
  dev builds only).
- `host_permissions`: the API origin only, as today.
- `externally_connectable.matches`: `https://jamful.social/*` and, in dev, `https://jamful.localhost/*`.
- `commands._execute_action` with a suggested shortcut.
- The Firefox build must still compile. Update its `data_collection_permissions` to match reality.

### 4.2 Likes store (local only)

`lib/likes-store.ts` (or similar) with a typed record: id, normalized URL (origin + path), origin,
title, icon URL, cover id, likedAt, lastPlayedAt, playCount, totalPlayMs, pinned, tags,
optional registry game id, `trackingEnabled` (host permission granted).

- Metadata in `storage.local`. Cover images in IndexedDB.
- Liking the current tab: the popup opening grants `activeTab`, which exposes the tab's URL, title
  and favicon. If the URL matches a bundled registry game, use the registry URL and name.
  Otherwise use origin + pathname. Capture a cover with `tabs.captureVisibleTab` if it works under
  `activeTab` (verify against current Chrome docs), downscaled to a small JPEG. Fall back to the favicon.
- After liking, request the optional host permission for that origin (`origin/*`) from the user
  gesture. If denied, the like is still saved with `trackingEnabled: false`. A Chrome popup can
  close when the permission dialog opens, so the background must also listen to
  `permissions.onAdded` / `onRemoved` and reconcile.
- Unliking removes the record and cover and releases the origin permission if no other like uses it.
- Export and import of likes as JSON.
- A URL matches a like when the origin is equal and the path equals or is under the like's path.
  Longest path wins.

### 4.3 Play tracking and presence

- Without `tabs`, `tab.url` is only visible for origins with a granted host permission. Detection
  therefore only ever sees liked games. Keep the existing event-driven design
  (`tabs.onUpdated`, `onActivated`, `windows.onFocusChanged`, alarms).
- Local play tracking (always, no account needed): while the focused active tab matches a tracked
  like, accumulate `totalPlayMs`, bump `playCount` per session, set `lastPlayedAt`.
- Presence: `POST /v2/presence` with the URL and visit id, renewed every `PRESENCE_RENEW_MS`,
  and `POST /v2/presence/stop` on leave. `share` is set only for a liked game.
- The bundled registry stays as metadata (names, icons) and as a "Discover" list. It no longer
  drives detection.

### 4.4 Account and API client

- `packages/extension-api`: replace the client with one covering every `/v2` route, typed from
  `social.ts`. Remove the v1 methods.
- Lazy account: `ensureAccount()` calls `POST /v2/auth/anonymous` once and stores the token. Nothing
  social is called before the user takes a social action. Migrating users who already hold a v1
  token keep working (their token's `sub` is still valid).
- Feed cache holds `FeedResponse`. Toolbar icon shows friends-online count as today and adds a
  pending-request indicator.
- X linking reuses the existing PKCE + `identity.launchWebAuthFlow` flow against the `/v2` routes.
- External messages (`runtime.onMessageExternal`), only from the `externally_connectable` origins:
  `ExternalMessage` → `ExternalPingResponse` / `ExternalAcceptInviteResponse`. Accepting an invite
  calls `ensureAccount()` first.

### 4.5 E2E build mode

A build flag `WXT_E2E=1` (never set for production or store builds) that:
- declares `http://localhost/*` and `http://127.0.0.1/*` as required `host_permissions`, so
  automation needs no permission dialogs;
- lets the popup and library pages target a tab through a `?e2eTabId=` query parameter, since an
  automated test opens `popup.html` as a normal tab and gets no `activeTab` grant.
Guard every such path so it is dead code in normal builds, and document it in the extension README.

### 4.6 Interfaces for the UI

Export a small, documented surface for the UI agent that follows: the likes store API with change
subscription, the account/session store, feed and friends caches, background message types, and
helpers for the current-tab state. Document it in `apps/extension/README.md`.

## 5. Extension UI (apps/extension/entrypoints/popup, entrypoints/library, components)

Built after the core lands. Dark theme, existing component style (Radix + Tailwind + lucide).

- **Popup** (about 380 px wide):
  - Current page card: Like / Liked, "Enable play tracking"
    if the permission was denied. Sensible state for non-game pages (`chrome://`, new tab).
  - Friends playing now: avatar, username, game name, **Play** button (opens `join_url ?? game.url`).
  - Navigation to Library (opens the full page), Friends, Account.
- **Friends view:** friend list, incoming requests with Accept / Decline, outgoing with Cancel, add
  by exact username with clear errors, invite link with Copy and Reset, block and unblock, remove friend.
  First visit shows a short explanation and a "Get started" action that creates the account.
- **Account view:** current username; "Claim a custom username" gated on verification with live
  availability check; verify by email (enter email, then the 6-digit code; the pending state must
  survive the popup closing) or link X; "who can send me requests"; invisible mode;
  "Recover an existing account" by email code or X; export / import likes; delete account with confirmation.
- **Library** (full tab page): responsive cover grid, search, sort (recently played, most played,
  recently liked, A–Z), tag filter, pin, edit title and tags, remove with undo, per-game play time
  and last played, per-game share switch, empty state that teaches the like gesture, and a Discover
  section from the bundled registry.
- Generated avatar (deterministic color + initial) when `avatar_url` is null.
- Every async action has loading, success and error states. Use the existing
  `user-facing-errors.ts` style for messages.

## 6. Website and copy (apps/website, PRODUCT_METADATA, store listing)

- New route `/add/$code`: fetch `GET /v2/invites/:code`, show the inviter, and an Accept button.
  Accept pings the extension through `chrome.runtime.sendMessage(extensionId, ...)`.
  If the extension answers, send `jamful:accept-invite` and show the result. If not, show the
  install call to action (Chrome Web Store URL) and tell the user to reopen the link after installing.
  Handle expired or unknown codes. Extension id comes from `VITE_EXTENSION_ID`, defaulting to the
  production id `inokkjgpmlfdlojccnpcopcdfoghgffa`. API base comes from `VITE_API_BASE_URL`.
- Rewrite `privacy.tsx` and `tos.tsx` to describe v2 accurately (section 2 above is the source of
  truth): what stays local, what the server stores, email hashing, optional X linking, presence,
  username policy (reserved names, holds, inactive-name reclamation at Jamful's discretion), deletion.
- Update homepage copy, `PRODUCT_METADATA` strings in `packages/shared/src/index.ts`
  (do not touch `social.ts`), `apps/extension/store/listing.json`, and the root `README.md`.

## 7. Rules for every agent

- Stay inside the files you own. If you need something from another area, say so in your report.
- Do not commit, push, deploy, or run anything against remote Cloudflare resources. No
  `wrangler deploy` (dry-run is fine), no `migrate:production`, no real email sends.
- Other agents are editing this checkout at the same time. Typecheck your own packages; a failure in
  a package you do not own is not yours to fix. Avoid new dependencies; if you need one, add it to
  your own `package.json` and run `bun install`, re-running if the lockfile changed under you.
- Verify platform behavior against current docs when unsure (Chrome extension APIs, Cloudflare
  Workers, D1, Email Service, WXT) instead of relying on memory.
- Finish with a report: what you built, what you verified and how, what you could not verify,
  every deviation from this spec with the reason, and anything another agent or the owner must do.
