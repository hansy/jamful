# Jamful server and API

How the server and extension behave underneath: privacy rules, API and permissions. **`docs/DESIGN.md` is
newer and wins** where the two disagree about what Jamful shows or does. This file supersedes
`docs/PRD.md` and `docs/MANUAL_SYNC_BACKEND_SPEC.md`. The API contract types are in
`packages/shared/src/social.ts`, `squad.ts` and `presence.ts`. Read those first.

## 1. What it is

1. **No sign-up needed.** For anything. What needs the server gets an anonymous account by itself.
2. **Friends.** Unique usernames, a permanent friend code each, and what friends are playing.
3. **Squads, following, curated games, Discover and public profiles**, as in `docs/DESIGN.md`.

Decisions already made by the product owner (do not relitigate):

- No X follow-graph import, no Discord. AT Protocol: see `docs/ATPROTO.md`.
- Signing up is by emailed code, Google, X or Bluesky. A new account from X or Bluesky keeps its username there
  if it is free. Any other gets a generated one such as `swift-otter-482`, and can then claim its own.
- Usernames are unique, with no numeric discriminator.
- Giving someone your friend code is consent: entering it makes both friends at once. There are no requests.
- "Play" is a plain link to the game's URL. `join_url` exists in the contract but is always empty until a
  developer SDK exists.
- Privacy first: minimal permissions, minimal data to the server.

## 2. Privacy rules (apply to every component)

- The extension must not request `tabs`, `<all_urls>`, `scripting`, `history`, or `bookmarks`.
- Until someone opens Add friends, curates or follows, there is no account, and saved games, avatar, play time and settings never leave the browser. Play activity
  leaves only as the anonymous daily usage report (3.9).
- With an anonymous account, the server stores the curated games and the avatar. It never hears of the other saved games.
- With a Jamful account, the server stores all saved games (address, title, when, and whether curated) and the avatar.
  Covers, tags, pins, play times and counts stay in the browser. Saved games are private; curated ones are
  public.
- The server receives a game URL as presence only from an account that is not Hidden, and it is shown
  only to friends. A squad's members see the squad's game, and who is ready or away.
- The usage report has no account, username, install or device identifier, is sent without the
  session token, is never finer than a day, and covers saved games only. Local and private network
  addresses are never sent. The server does not store the report or the IP address with the totals.
- Game URLs are stored as origin + path only. Query strings and hashes are dropped server side
  and client side before sending.
- Email addresses are stored as they are (trimmed, lowercase), only to sign in with. No answer from the API holds one.
- No X refresh tokens are stored. X scopes are `users.read tweet.read` only.
- There is no user directory, search, or browse. Lookup is by exact username only. Who follows someone is never
  listed, only how many.

## 3. Backend (apps/worker)

Request and response bodies are the types in `social.ts`.
Errors are `ApiErrorResponse` with an `ApiErrorCode`. CORS must allow
`GET, POST, PUT, PATCH, DELETE, OPTIONS`.

### 3.1 Versions

Addresses carry no version (the owner's decision, 2026-12-28). Change routes only in ways that older extensions can
ignore: new routes, new fields, new optional parameters. If something ever has to break, have the extension send a
date in a header, as Stripe does, and treat a request without one as the oldest version.

`GET /health` says whether the server is up.

### 3.2 Sessions

JWT (`auth-jwt.ts`) with `sub` = user id, 30-day expiry. `GET /me` returns a refreshed token in a
response header.

An account with no way to sign in is anonymous (`Me.anonymous`). It can do everything but pick a username. Its token
lasts two years, since nothing else leads back to it, and stops working once the account is a Jamful account. It has
no AT Protocol account. Changing `JWT_SECRET` locks everyone out of their anonymous accounts for good.

`src/cleanup.ts` deletes anonymous accounts once a day: ones with no friends, follows, followers, saved games or squad
after 30 days without use, and any other after two years, when no token for it works.

Signing in with an anonymous account's token (`src/sign-in.ts`):
- If the email, Google, X or Bluesky account is new to Jamful, the anonymous account gets it, and is a Jamful account
  from then on. `created` is true.
- If it already has an account, friends, follows, followers, curated games and the place in a squad move to
  that one, which keeps its own username, avatar and stars. It is hidden if either was, and takes the friend code if
  it has none. The anonymous one is deleted.

| Route | Auth | Behavior |
|---|---|---|
| `POST /auth/anonymous` | none | Body `{}`, which keeps other sites from calling it through their visitors. Makes an anonymous account. Returns `SessionResponse`. Rate limited per IP. |
| `GET /me` | yes | Returns `Me`. |
| `PUT /me/avatar` | yes | Body `{ avatar }`. Returns `Me`. |
| `PUT /me/hidden` | yes | Body `{ hidden }`. Hidden ends the visit friends see and refuses new ones. Returns `Me`. |
| `DELETE /me` | yes | Deletes the account and everything attached to it. |

Google, X and Bluesky sign-in in a tab (`/auth/oauth/*`) is in `docs/ATPROTO.md`. With a Jamful account, only
Bluesky can be added.

X sign-in rules:
- If the X account is already linked to user U, return a session for U.
- Else create a new user linked to X, with the same username if it is free, or a generated one.
- Never store X access or refresh tokens.

### 3.3 Signing in by email (6-digit codes, no links)

| Route | Auth | Behavior |
|---|---|---|
| `POST /auth/email/start` | none | Body `{ email }`. Always sends a code and returns `{ ok: true }`. |
| `POST /auth/email/verify` | optional | Body `{ email, code }`. Returns `SessionResponse` for the account with that email, creating a verified one if none. |

- Normalize email with trim + lowercase. Codes expire after `EMAIL_CODE_TTL_MS`, allow
  `EMAIL_CODE_MAX_ATTEMPTS`, are stored hashed, and are single use. Sends and tries are rate limited per email
  address and per IP. There is no limit on all of Jamful
  together (owner, 2026-12-29): only if it turns out to be needed.
- Production sending uses Cloudflare Email Service (load the `cloudflare-email-service` skill and
  follow current docs). Sender domain is `jamful.social`.
- Dev mode: when the var `EMAIL_DEV_OUTBOX=1` is set (only ever in `.env.local`, written by
  `scripts/dev-setup.ts`), do not send. Store the plaintext code in a dev table and expose
  `GET /dev/outbox?email=` returning `{ code }`. That route must return 404 when the var is unset.
  It must be impossible to enable in production config.

### 3.4 Usernames

- All match `USERNAME_PATTERN`, the rules for an AT Protocol handle: 3 to 18 letters, digits or hyphens, with
  a letter or digit at each end. A username and its handle are then the same.
- Generated: `adjective-noun-NNN`. Retry on collision.
- From X or Bluesky: `usernameFrom` makes the name fit the rules (each underscore becomes a
  hyphen, or is dropped at either end; a handle counts up to its first dot). If it is valid and free the account is created with it, as if claimed, and it can still be
  renamed right away. Otherwise the username is generated.
- Custom: stored with a lowercased `username_norm` under a unique
  index, not in the reserved list (`jamful`, `admin`, `support`, `official`, `mod`, `moderator`,
  `staff`, `help`, `system`, `root`, `null`, `undefined`, `me`, `you`, `everyone`, `here`, close
  variants, and `xn--` names). The unique index settles races.
- Renaming is limited to once per `USERNAME_RENAME_COOLDOWN_MS`,
  and puts the old custom name on hold for `USERNAME_HOLD_MS` (the same user may take it back).

| Route | Auth | Behavior |
|---|---|---|
| `GET /usernames/check?name=` | yes | `UsernameCheckResponse`. Rate limited. |
| `PUT /me/username` | yes | Body `{ username }`. Returns `Me`. |

Both need a Jamful account.

### 3.5 Friends, friend codes, blocks

| Route | Auth | Behavior |
|---|---|---|
| `GET /friends?after=&q=` | yes | `FriendsResponse`: `PEOPLE_PAGE` at a time, by username. `next` is what `after` takes for the following page, null at the end. `q` keeps those with it in their username. `GET /following` takes both too. |
| `POST /friends` | yes | Body `{ code }`. `AddFriendResponse`. Both friendship rows at once. `added` is false when they already were friends. |
| `DELETE /friends/:userId` | yes | Unfriend (both rows). |
| `GET /friend-code` | yes | `FriendCodeResponse`: your own, made the first time. |
| `GET /blocks`, `POST /blocks`, `DELETE /blocks/:userId` | yes | Blocking. Nothing in the extension or website uses them now. |

Rules:
- One permanent code per account: `FRIEND_CODE_LENGTH` characters of `FRIEND_CODE_ALPHABET`, read with
  `readFriendCode`. No expiry and no way to change it.
- `MAX_FRIEND_CODES_PER_HOUR` tries per account and 60 per IP, right or wrong. Nothing says whose a code is
  without trying it.
- Your own code returns `cannot_add_self`. When either has blocked the other, `friend_code_not_found`.
- Blocking also removes the friendship and follows. The one blocked is not told and still sees their own follow.

### 3.6 Presence, feed and squads

| Route | Auth | Behavior |
|---|---|---|
| `POST /presence` | yes | Body `PresenceRequest`. Starts or renews a visit. `not_found` unless the player has curated the game and is not Hidden; changing either ends the visit at once. |
| `POST /presence/stop` | yes | Body `PresenceStopRequest`. Ends it. |
| `GET /feed` | yes | `FeedResponse`: friends playing now. |
| `POST /squad/{sync,invite,join,decline,ready,leave}` | yes | Every one answers with `SquadState`. Rules in `squad.ts`. A game is only ever one of the approved ones. |

- Validate `url`: `https:` on a public host only, except `http://localhost` and `http://127.0.0.1`
  when `ALLOW_INSECURE_GAME_URLS=1` is set (dev only). Normalize to origin + path, max 512 chars.
- One `presence_current` row per account (`session_id` = `sid`). The feed ignores rows older than
  `PRESENCE_LEASE_MS`, and returns a hash of the `sid` as `session_id`, never the `sid`.
- Feed game name: the title, otherwise the hostname. Its cover comes from `games`, by address.
- The feed reads from a `friendships` table (one row per direction).

### 3.6a Saved and curated games, profiles, Discover, following

The routes are listed in `apps/worker/README.md` and their shapes and limits are in `social.ts`.

### 3.7 Data model

`apps/worker/migrations/`. Production has real users, so a migration has to keep their rows.

### 3.8 Backend tests

`vitest` with `@cloudflare/vitest-plugin`, in `apps/worker/test`. Only what would hurt if it broke: sign-in, privacy,
cost, lost data, and the rules of friends, squads and curated games.

### 3.9 Anonymous usage report

Contract: `UsageReportRequest` in `social.ts`.

- `POST /usage`, no auth, returns `OkResponse`. Validate, add to per-game, per-day counters,
  discard the report. Nothing links a report to a user. The IP is used only for the rate limit, as a
  keyed hash held at most 2 days.
- Games count under their address. Totals for an address with few players that is not in `games` are
  deleted after 45 days. Private and local
  addresses are dropped.
- Extension: once a day, one report for the previous UTC day, for saved games only. It holds play
  time and session buckets, saved or removed that day, first-play and first-active-day flags,
  library-count bucket, browser family and version. No auth header, no identifiers.
- On by default, switchable in settings (off: nothing recorded or sent). Firefox sends only with
  the "browsing activity" data consent.
- Purpose: basic numbers, later also for game developers. No third-party analytics.

## 4. Extension

How the background, storage and pages fit together is in `apps/extension/README.md`.

### 4.1 Manifest

- `permissions`: `storage`, `alarms`, `activeTab`.
- `host_permissions`: none. The API accepts extension origins (CORS).
- `optional_host_permissions`: none. Jamful never asks for access to a site (decided 2026-12-26).
- `externally_connectable.matches`: the website's origin (`WXT_SITE_URL`). Firefox has no such key.
- `commands._execute_action` with a suggested shortcut.

### 4.2 Saved games

- Kept in `storage.local`, covers in IndexedDB, and copied to the account once there is one
  (`lib/background/saved.ts`).
- Saving the current tab: the popup opening grants `activeTab`, which exposes the tab's URL, title
  and favicon. The address kept is origin + pathname.
  A game Jamful has no picture for gets a small one of the page, which stays on this browser.
- A URL matches a saved game when the origin is equal and the path equals or is under its path.
  Longest path wins.

### 4.3 Play tracking and presence

- A tab's address is readable only after a click on Jamful there. Tabs Jamful opened are remembered. So a
  game someone goes to themselves counts, and shows to friends, only once they click Jamful on it. A game
  that loads another page of its own can drop off until the next click. Play time is counted on the device for everyone.
- Presence: `POST /presence` after half a minute on a game, renewed every `PRESENCE_RENEW_MS`, and
  `POST /presence/stop` on leaving. Only on a game the player has curated, and
  not while Hidden.
- Random game is picked on the device from a batch of `RANDOM_BATCH` approved games (`GET /random`, the
  same for everyone, no session sent). A new batch is asked for once the old one is an hour old or used up.

### 4.4 Website messages

Only from the website's origin: `ExternalMessage` in `social.ts`.

### 4.5 E2E build mode

`WXT_E2E=1`, never set for production or store builds. See `apps/extension/README.md`.
