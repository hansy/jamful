# Jamful server and API

How the server and extension behave underneath: privacy rules, API and permissions. **`docs/DESIGN.md` is
newer and wins** where the two disagree about what Jamful shows or does. The API contract types are in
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
- Works with any web game, with nothing to integrate for its developer. "Play" is a plain link to the game's URL.
- Privacy first: minimal permissions, minimal data to the server.

## 2. Privacy rules (apply to every component)

- The extension must not request `tabs`, `<all_urls>`, `scripting`, `history`, or `bookmarks`.
- Until someone opens Add friends, curates or follows, there is no account, and saved games, avatar, play time and settings never leave the browser. Play activity
  leaves only as usage stats, and only after a yes on the welcome screen (3.8).
- With an anonymous account, the server stores the curated games and the avatar. It never hears of the other saved games.
- With a Jamful account, the server stores all saved games (address, title, when, and whether curated) and the avatar.
  Covers, pins, play times and counts stay in the browser. Saved games are private; curated ones are
  public.
- The server receives a game URL as presence only from an account that is not Hidden, and it is shown
  only to friends. A squad's members see the squad's game, and who is ready or away.
- Usage stats go out only after a yes, and never hold a username, an email address, anything typed, or a site that
  is not a game saved or opened with Jamful. Jamful's own counts have no identifier, and the server stores neither the
  time nor the IP address with them. PostHog gets a random id per browser, which Jamful's server never sees, and the
  address of a game only when it is approved for Random game.
- Game URLs are stored as origin + path only. Query strings and hashes are dropped server side
  and client side before sending.
- Email addresses are stored as they are (trimmed, lowercase), only to sign in with. No answer from the API holds one.
- No X refresh tokens are stored. X scopes are `users.read tweet.read` only.
- There is no user directory, search, or browse. Lookup is by exact username only. Who follows someone is never
  listed, only how many.

## 3. Backend (apps/worker)

Request and response bodies are the types in `social.ts`.
Errors are `{ error, message }` with an `ApiErrorCode`. Routes that read a JSON body require
`Content-Type: application/json`, so other sites must pass a CORS preflight.

### 3.1 Routes

| Route | Session | What it does |
|---|---|---|
| `GET /health` | none | Whether the server is up |
| `POST /auth/anonymous` | none | Body `{}`, which keeps other sites from calling it through their visitors. Makes an anonymous account. |
| `POST /auth/email/start`, `POST /auth/email/verify` | optional | Sign in or sign up by email. A code is always sent. |
| `POST /auth/oauth/start`, `POST /auth/oauth/claim` | optional | Sign in with Google, X or Bluesky, or add Bluesky to a Jamful account |
| `GET /auth/oauth/:provider/callback` | none | Where Google, X and Bluesky send the browser back |
| `GET /oauth/client-metadata.json` | none | Tells other AT Protocol servers who Jamful is |
| `GET /me`, `DELETE /me` | yes | `Me`, with a fresh token in `X-Jamful-Access-Token`. Deleting takes everything attached to the account. |
| `PUT /me/avatar` | yes | `{ avatar }` from `packAvatar`, stored re-packed |
| `PUT /me/hidden` | yes | `{ hidden }`. Hidden ends the visit friends see and refuses new ones, from any browser. |
| `DELETE /me/bluesky` | yes | Disconnects Bluesky. Refused if it is the only way to sign in. |
| `GET /usernames/check?name=`, `PUT /me/username` | Jamful account | Whether a username is free, and taking it |
| `GET /friends`, `POST /friends`, `DELETE /friends/:userId` | yes | Friends. `{ code }` adds one at once. |
| `GET /friend-code` | yes | Your own, made the first time |
| `GET /following`, `POST /following`, `DELETE /following/:userId` | yes | Following. Followers are never listed. |
| `GET /saved`, `POST /saved`, `POST /saved/remove` | yes | Your saved games, up to 100 changes at a time |
| `PUT /saved/curated` | yes | `{ url, curated }`: puts a saved game on your public profile, or takes it off |
| `GET /people/:username` | none | A public profile: name, number of followers, and curated games, `PROFILE_PAGE` at a time |
| `GET /people/:username/relation` | yes | Whether they are your friend, whether you follow them, and what a friend is playing |
| `GET /discover` | yes | 20 games, balanced between your friends and the people you follow, without any you saved. Changes once a day. |
| `GET /random` | none | `RANDOM_BATCH` approved games, the same for everyone |
| `POST /presence`, `POST /presence/stop` | yes | Start, renew or end the visit friends see |
| `GET /feed` | yes | Friends playing now |
| `POST /squad/{sync,invite,join,decline,ready,leave}` | yes | Squads. Every one answers with `SquadState`. |
| `POST /usage` | none | Adds one to the counts of a game (3.8) |
| `GET /dev/outbox?email=` | none | Local dev only. 404 elsewhere. |

Lists of people come `PEOPLE_PAGE` at a time by username. `next` is what `after` takes for the following page, null at the
end. `q` keeps those with it in their username.

Addresses carry no version (the owner's decision, 2026-12-28). Change routes only in ways that older extensions can
ignore: new routes, new fields, new optional parameters. If something ever has to break, have the extension send a
date in a header, as Stripe does, and treat a request without one as the oldest version.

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

Google, X and Bluesky sign-in in a tab (`/auth/oauth/*`) is in `docs/ATPROTO.md`. With a Jamful account, only
Bluesky can be added.

X sign-in rules:
- If the X account is already linked to user U, return a session for U.
- Else create a new user linked to X, with the same username if it is free, or a generated one.
- Never store X access or refresh tokens.

### 3.3 Signing in by email (6-digit codes, no links)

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

### 3.5 Friend codes

- One permanent code per account: `FRIEND_CODE_LENGTH` characters of `FRIEND_CODE_ALPHABET`, read with
  `readFriendCode`. No expiry and no way to change it.
- `MAX_FRIEND_CODES_PER_HOUR` tries per account and 60 per IP, right or wrong. Nothing says whose a code is
  without trying it.
- Your own code returns `cannot_add_self`.

### 3.6 Presence, feed and squads

- Validate `url`: `https:` on a public host only, except `http://localhost` and `http://127.0.0.1`
  when `ALLOW_INSECURE_GAME_URLS=1` is set (dev only). Normalize to origin + path, max 512 chars.
- One `presence_current` row per account. A visit is `not_found` unless the player has curated the game and is not Hidden;
  changing either ends it at once. The feed ignores rows older than `PRESENCE_LEASE_MS`, and never holds the `sid`.
- Feed game name: the title, otherwise the hostname. Its cover comes from `games`, by address.
- Squads are only in D1, and nothing runs on a timer: whoever reads a squad first removes members and invites that are
  too old, and moves it if that leaves everyone ready. A game is only ever one of the approved ones. The rules are in
  `packages/shared/src/squad.ts`.
- Each IP gets 600 requests a minute of any kind, and 120 a minute for presence, public profiles, Random game and
  Discover together, counted without the database. An IPv6 address counts as its /64.

### 3.7 Data model

`apps/worker/migrations/`. Production has real users, so a migration has to keep their rows.

### 3.8 Usage stats

One choice covers all of it: the box on the welcome screen, and later Share usage stats in Settings. Until it is
made, and after a no, nothing is recorded or sent. The box starts ticked except in Europe, which goes by the time zone
(`apps/extension/lib/europe.ts`). Firefox also asks for its "technical and interaction" and "browsing activity" data
consents. Off deletes the random id and what is still unsent. Everything is sent as it happens, from
`apps/extension/lib/background/stats.ts`, and what could not be sent waits in the browser.

**Jamful's server**: what happens to each game, approved or not, including which new ones are catching on.

- `POST /usage`, no auth, `UsageEventRequest` in `social.ts`: a game was saved or removed, or was played for two
  minutes for the first time that week in that browser. The browser remembers which games it has told of, so weekly
  players are counted without an identifier.
- The server adds one to the game's row for the day and keeps nothing else. The IP is used only for the rate limit, as
  a keyed hash held at most 2 days. Private and local addresses are dropped.
- Totals for an address with few players that is not in `games` are deleted after 45 days.

**PostHog**: what players do, one by one, under a random id made in the browser. It is plain requests to PostHog's
`/batch/` in the US, with none of its code in the extension, and only in builds with `WXT_POSTHOG_KEY`. Every event is without a
person profile or a place, and has `browser`, `version`, `account` (`none`, `anonymous`, `jamful`) and `friends` (a
range). `game` is there only for approved games.

| Event | With |
|---|---|
| `started` | The first time, or after turning stats on again |
| `popup_opened`, `screen_opened` | `screen` |
| `random_pressed` | `game` |
| `game_opened`, `game_played` | `game`, `source`. Played is two minutes, with `saved` and `first_this_week`. |
| `game_saved`, `game_removed`, `game_pinned`, `game_unpinned`, `game_curated`, `game_uncurated` | `game`, and `source` for a save |
| `undone` | `what` was undone: `save`, `remove` or `uncurate` |
| `searched`, `filtered`, `sorted` | `screen` or `by`, never the words |
| `friend_code_copied`, `friend_added`, `friend_removed` | |
| `person_looked_up`, `person_followed`, `person_unfollowed`, `profile_opened` | |
| `squad_invited`, `squad_joined`, `squad_declined`, `squad_ready`, `squad_not_ready`, `squad_moved`, `squad_left` | `size` |
| `sign_in_started`, `signed_in`, `sign_in_added` | `method`, and `created` for a new account |
| `username_picked`, `signed_out`, `account_deleted`, `avatar_saved`, `status_changed`, `bluesky_disconnected` | `hidden` for the status |

`source` is how they got to a game: `random`, `discover`, `saved`, `friend`, `squad`, `profile` or `direct`.

## 4. Extension

The permissions, the E2E build, and how the background, storage and pages fit together are in `apps/extension/README.md`.

### 4.1 Saved games

- Kept in `storage.local`, covers in IndexedDB, and copied to the account once there is one
  (`lib/background/saved.ts`).
- Saving the current tab: the popup opening grants `activeTab`, which exposes the tab's URL, title
  and favicon. The address kept is origin + pathname.
  A game Jamful has no picture for gets a small one of the page, which stays on this browser.
- A URL matches a saved game when the origin is equal and the path equals or is under its path.
  Longest path wins.

### 4.2 Play tracking and presence

- A tab's address is readable only after a click on Jamful there. Tabs Jamful opened are remembered. So a
  game someone goes to themselves counts, and shows to friends, only once they click Jamful on it. A game
  that loads another page of its own can drop off until the next click. Play time is counted on the device for everyone.
- Presence: `POST /presence` after half a minute on a game, renewed every `PRESENCE_RENEW_MS`, and
  `POST /presence/stop` on leaving. Only on a game the player has curated, and
  not while Hidden.
- Random game is picked on the device from a batch of `RANDOM_BATCH` approved games (`GET /random`, the
  same for everyone, no session sent). A new batch is asked for once the old one is an hour old or used up.

### 4.3 Website messages

Only from the website's origin: `ExternalMessage` in `social.ts`.
