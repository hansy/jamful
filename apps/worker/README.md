# Jamful API worker

Cloudflare Worker behind `https://api.jamful.social`. It serves the API
(contract in `packages/shared/src/social.ts`, `squad.ts` and `presence.ts`, spec in `docs/API.md`).

Bindings: D1 `JAMFUL_D1`, rate limiters `REQUEST_LIMIT` and `IP_LIMIT`, Email Service `EMAIL` (`send_email`).

## Run locally

From `apps/worker`:

```sh
bun install                      # once, from the repo root
PORT=8787 bun run dev:local      # plain wrangler dev on http://127.0.0.1:8787
```

`dev:local` runs `dev:setup`, applies D1 migrations locally, then
`wrangler dev --ip 127.0.0.1 --port $PORT`. No Cloudflare account access is needed.
`bun run dev` does the same behind [portless](https://www.npmjs.com/package/portless) at
`https://api.jamful.localhost`.

Health check: `curl http://127.0.0.1:8787/health` returns `{"ok":true}`.

### People to try it with

```sh
bun run seed:local -- small big empty   # or just one; small if none. Takes --persist-to
bun run bot:local -- --port 8790 gus sam --invites tester
```

`seed:local` only writes the local database, and needs Node 20 or later like wrangler. `small` is
`tester` with the people from the design, `big` is `tester-100`, `tester-1000` and `tester-curated`,
`empty` is `tester-0`. Sign in as anyone seeded with `<name>@example.test` and read the code from the
dev outbox. `bot:local` plays seeded friends against a running `dev:local`, so squads can be tried
alone. `--closes` makes them close the game after a while.

### `.env.local`

`bun run dev:setup` creates `.env.local` from `.env.example` and fills in:

| Var | Value | Purpose |
|---|---|---|
| `JWT_SECRET` | generated | session signing |
| `EMAIL_DEV_OUTBOX` | `1` | don't send email, store codes for `GET /dev/outbox` |
| `ALLOW_INSECURE_GAME_URLS` | `1` | accept `http://localhost` / `http://127.0.0.1` presence URLs |
| `DEV_RELAX_RATE_LIMITS` | `1` | rate limits x100 for automated testing |
| `SITE_URL` | `https://jamful.localhost` | the website: its pages may call the API, and sign-ins end there |
| `API_URL` | `http://127.0.0.1:8787` | where Google and Bluesky send the browser back: they refuse `*.localhost`, so signing in with them needs port 8787 |
| `ATPROTO_ACCOUNT_KEY` | generated | encrypts Bluesky sessions |

`X_CLIENT_ID` / `X_CLIENT_SECRET` are only needed for X sign-in, and `GOOGLE_CLIENT_ID` /
`GOOGLE_CLIENT_SECRET` for Google. The `ATPROTO_*` ones are in `docs/ATPROTO.md`. Existing values are
never overwritten; delete a line and rerun `dev:setup` to restore the default.

The dev-only flags work only when the var is exactly `1` **and** the request reaches the
worker on a local host (`localhost`, `127.0.0.1`, `[::1]`, `*.localhost`). `wrangler.jsonc`
sets `dev.host` to `api.jamful.localhost` so `wrangler dev` keeps the request on a local
host. Production is served on `api.jamful.social`, so these flags can't take effect there
even if someone sets them by mistake.

### Getting email codes in dev

```sh
curl -X POST http://127.0.0.1:8787/auth/email/start -H "Content-Type: application/json" -d '{"email":"me@example.com"}'
curl "http://127.0.0.1:8787/dev/outbox?email=me@example.com"   # {"code":"123456"}
```

The outbox holds the latest code per address and returns 404 when
`EMAIL_DEV_OUTBOX` is off or nothing was sent.

## Scripts

| Script | What it does |
|---|---|
| `bun run test` | vitest + `@cloudflare/vitest-plugin` (Workers runtime, D1) |
| `bun run typecheck` | `tsc` for `src/` and `test/` |
| `bun run build` | `wrangler deploy --dry-run` |
| `bun run cf-types` | regenerate `worker-configuration.d.ts` (reads `.env.example` for secret names) |
| `bun run migrate:local` | apply D1 migrations to the local database |

Tests pin every env value in `vitest.config.ts`, so `.env.local` does not affect them.

## Sessions

An account without email, Google, X or Bluesky is anonymous. Signing in with its token makes it a Jamful account, or
moves what it has to the one there already is (`src/sign-in.ts`).

`Authorization: Bearer <jwt>`, HS256, `sub` = user id, 30-day expiry (two years for an anonymous account). `GET /me` returns
a fresh 30-day token in the `X-Jamful-Access-Token` response header (exposed via CORS).
Clients should replace their stored token with it, so active users never expire.

## Routes

Request and response types are in `packages/shared/src/social.ts`, `squad.ts` and `presence.ts`. Errors are
`{ error, message }`.

| Route | Auth | Notes |
|---|---|---|
| `POST /auth/anonymous` | none | `{}`. Makes an anonymous account. 60 an hour per IP. |
| `GET /me` | yes | `Me`, plus a refreshed token in `X-Jamful-Access-Token` |
| `DELETE /me` | yes | Deletes the account. |
| `PUT /me/avatar` | yes | `{ avatar }` from `packAvatar`, stored re-packed → `Me`. 120 an hour. |
| `PUT /me/hidden` | yes | `{ hidden }` → `Me`. Friends see nothing they play, from any browser |
| `POST /auth/email/start`, `POST /auth/email/verify` | optional | Sign in or sign up by email. A code is always sent. |
| `POST /auth/oauth/start`, `POST /auth/oauth/claim` | optional | Google, X or Bluesky sign-in, or adding Bluesky to the signed-in account. Bluesky needs a `handle`. |
| `GET /auth/oauth/:provider/callback` | none | Where Google, X and Bluesky send the browser back |
| `GET /oauth/client-metadata.json` | none | Tells other AT Protocol servers who Jamful is |
| `DELETE /me/bluesky` | yes | Disconnects Bluesky → `Me`. Refused if it is the only way to sign in. |
| `GET /usernames/check`, `PUT /me/username` | yes | Username availability and rename |
| `GET /friends`, `POST /friends`, `DELETE /friends/:id` | yes | Friends, `PEOPLE_PAGE` at a time by username (`?after=`), or those with `?q=` in theirs. `{ code }` adds one at once. |
| `GET /blocks`, `POST /blocks`, `DELETE /blocks/:id` | yes | Blocks. No app uses them now. |
| `GET /friend-code` | yes | Your own friend code |
| `GET /saved`, `POST /saved`, `POST /saved/remove` | yes | Your saved games, up to 100 changes at a time. Nobody else can see them. |
| `PUT /saved/curated` | yes | `{ url, curated }`: puts a saved game on your public profile, or takes it off |
| `GET /people/:username` | none | Someone's public profile: their name, how many followers they have, and their curated games, `PROFILE_PAGE` at a time (`?after=` takes the `next` of the page before) |
| `GET /people/:username/relation` | yes | Whether they are your friend, whether you follow them, and what they are playing if you are friends |
| `GET /discover` | yes | 20 games, balanced between your friends and the people you follow, without any you have saved. Changes once a day |
| `GET /following`, `POST /following`, `DELETE /following/:userId`, `DELETE /followers/:userId` | yes | Following, in pages and with search like friends. Followers are never listed. |
| `POST /presence`, `POST /presence/stop` | yes | Start, renew or end the visit friends see |
| `POST /squad/sync`, `invite`, `join`, `decline`, `ready`, `leave` | yes | Squads. Every one answers with `SquadState`. |
| `GET /feed` | yes | Friends' shared presence |
| `POST /usage` | none | `UsageReportRequest` → `{ ok: true }`. Anonymous daily stats, see below. |
| `GET /dev/outbox?email=` | none | Local dev only. 404 elsewhere. |

## Presence and squads

- Presence is one `presence_current` row per account. The extension sends nothing while the player
  is Hidden, and the feed ignores rows older than the lease.
- The `ratelimits` bindings limit each IP with no D1 writes: 600 requests a minute of any kind, and 120 a minute
  for presence, public profiles, Random game and Discover together.
- Squads are only in D1 (`squads`, `squad_members`, `squad_invites`), and nothing runs on a timer:
  whoever reads a squad first removes members and invites that are too old, and moves it if that
  leaves everyone ready. The rules are in `packages/shared/src/squad.ts` and `src/squads.ts`.
- A sync usually costs one batch of reads, and at most one write every 20 seconds.

## Usage statistics

`POST /usage` (no auth, `UsageReportRequest`) takes one anonymous report per browser per
finished UTC day. The worker adds it to per-day counters (migration 0005) and discards it. It
never reads the `Authorization` header and never logs the body or the IP; the per-IP limit
(120 an hour) stores only an HMAC of the IP for at most two days. Everywhere, an IPv6 address counts as its /64.

- `usage_game_daily` (day, game_key): `game_key` is the normalized URL (rows from before
  migration 0009 can have `registry:<id>`). Counters: `players`, `new_players`, `weekly_players`, `monthly_players`,
  `returning_players`, `sessions`, play-time buckets `time_0_5` … `time_120_plus`, `likes_added`,
  `likes_removed`. Private and local URLs are dropped on arrival. Rows older than 45 days
  are pruned unless the game is in `games` or that URL has had a calendar month with 5+ monthly players.
- `usage_install_daily` (day): `installs`, `weekly_installs`, `monthly_installs`, `playing_installs`.
- `usage_dim_daily` (day, dim, value): `count` per `library`, `browser`, `version` value.

Unique counts come from flags the extension sets locally, so sum `weekly_*` over one ISO week
(Monday to Sunday, UTC) and `monthly_*` over one calendar month; never sum them across weeks
or months. A report arrives the day after, so the current day has no data and the current
week or month is partial. The Monday of a day's week is `date(day, 'weekday 0', '-6 days')`.

Run any query below with:

```sh
bunx wrangler d1 execute JAMFUL_D1 --remote --command "<query>"
```

Players per game: yesterday, per ISO week, per month.

```sql
SELECT game_key, players, sessions FROM usage_game_daily WHERE day = date('now', '-1 day') ORDER BY players DESC LIMIT 50;
```

```sql
SELECT date(day, 'weekday 0', '-6 days') AS week, game_key, SUM(weekly_players) AS weekly_players FROM usage_game_daily WHERE day >= date('now', 'weekday 0', '-55 days') GROUP BY week, game_key ORDER BY week DESC, weekly_players DESC;
```

```sql
SELECT substr(day, 1, 7) AS month, game_key, SUM(monthly_players) AS monthly_players FROM usage_game_daily WHERE day >= date('now', 'start of month', '-2 months') GROUP BY month, game_key ORDER BY month DESC, monthly_players DESC;
```

Trending: this ISO week so far versus all of last week, games with at least 10 players this week.

```sql
SELECT game_key, SUM(CASE WHEN day >= date('now', 'weekday 0', '-6 days') THEN weekly_players ELSE 0 END) AS this_week, SUM(CASE WHEN day < date('now', 'weekday 0', '-6 days') THEN weekly_players ELSE 0 END) AS last_week, ROUND(1.0 * SUM(CASE WHEN day >= date('now', 'weekday 0', '-6 days') THEN weekly_players ELSE 0 END) / MAX(1, SUM(CASE WHEN day < date('now', 'weekday 0', '-6 days') THEN weekly_players ELSE 0 END)), 2) AS growth FROM usage_game_daily WHERE day >= date('now', 'weekday 0', '-13 days') GROUP BY game_key HAVING this_week >= 10 ORDER BY growth DESC, this_week DESC LIMIT 25;
```

New players per game, per ISO week.

```sql
SELECT date(day, 'weekday 0', '-6 days') AS week, game_key, SUM(new_players) AS new_players FROM usage_game_daily WHERE day >= date('now', 'weekday 0', '-27 days') GROUP BY week, game_key ORDER BY week DESC, new_players DESC;
```

Average minutes per player-day (bucket midpoints 2.5, 10, 22.5, 45, 90, 180) and sessions per
player-day, last 28 days, games with 20+ player-days.

```sql
SELECT game_key, SUM(players) AS player_days, ROUND((2.5 * SUM(time_0_5) + 10 * SUM(time_5_15) + 22.5 * SUM(time_15_30) + 45 * SUM(time_30_60) + 90 * SUM(time_60_120) + 180 * SUM(time_120_plus)) / SUM(players), 1) AS avg_minutes, ROUND(1.0 * SUM(sessions) / SUM(players), 2) AS sessions_per_player FROM usage_game_daily WHERE day >= date('now', '-28 days') GROUP BY game_key HAVING player_days >= 20 ORDER BY player_days DESC;
```

Week-over-week retention: players this week who also played last week, divided by last week's
players. The current week is partial; read the row for the last full week.

```sql
WITH w AS (SELECT game_key, date(day, 'weekday 0', '-6 days') AS week, SUM(weekly_players) AS players, SUM(returning_players) AS returned FROM usage_game_daily WHERE day >= date('now', 'weekday 0', '-55 days') GROUP BY game_key, week) SELECT cur.week, cur.game_key, prev.players AS last_week_players, cur.returned, ROUND(1.0 * cur.returned / prev.players, 2) AS retention FROM w cur JOIN w prev ON prev.game_key = cur.game_key AND prev.week = date(cur.week, '-7 days') WHERE prev.players >= 5 ORDER BY cur.week DESC, retention DESC;
```

Most liked, last 30 days.

```sql
SELECT game_key, SUM(likes_added) AS likes, SUM(likes_removed) AS unlikes, SUM(likes_added) - SUM(likes_removed) AS net FROM usage_game_daily WHERE day >= date('now', '-30 days') GROUP BY game_key ORDER BY net DESC LIMIT 25;
```

Active installs per day, per ISO week, per month.

```sql
SELECT day, installs, playing_installs FROM usage_install_daily ORDER BY day DESC LIMIT 30;
```

```sql
SELECT date(day, 'weekday 0', '-6 days') AS week, SUM(weekly_installs) AS weekly_installs FROM usage_install_daily GROUP BY week ORDER BY week DESC LIMIT 12;
```

```sql
SELECT substr(day, 1, 7) AS month, SUM(monthly_installs) AS monthly_installs FROM usage_install_daily GROUP BY month ORDER BY month DESC LIMIT 12;
```

Library size and version share, last 7 days (install-days; one install counts once per day).
Use `dim = 'browser'` the same way.

```sql
SELECT value AS library, SUM(count) AS install_days, ROUND(100.0 * SUM(count) / (SELECT SUM(count) FROM usage_dim_daily WHERE dim = 'library' AND day >= date('now', '-7 days')), 1) AS pct FROM usage_dim_daily WHERE dim = 'library' AND day >= date('now', '-7 days') GROUP BY value ORDER BY install_days DESC;
```

```sql
SELECT value AS version, SUM(count) AS install_days, ROUND(100.0 * SUM(count) / (SELECT SUM(count) FROM usage_dim_daily WHERE dim = 'version' AND day >= date('now', '-7 days')), 1) AS pct FROM usage_dim_daily WHERE dim = 'version' AND day >= date('now', '-7 days') GROUP BY value ORDER BY install_days DESC;
```

## Friend codes

`users.friend_code` (migration 0010) is made the first time its owner asks for it and never changes. The rules
are in `docs/API.md`, 3.5. The tables `friend_requests` and `invites` and the column
`users.friend_request_policy` are left from before codes. Nothing reads them.

Routes that read a JSON body require `Content-Type: application/json`. Anything
else gets 400 `invalid_request`, so cross-site callers must pass a CORS preflight.

## CORS

`Access-Control-Allow-Origin` is echoed only for these origins:

- the `SITE_URL` origin;
- `chrome-extension://`, `moz-extension://` and `safari-web-extension://` origins;
- `http(s)://localhost`, `127.0.0.1`, `[::1]` and `*.localhost` origins, but only when the
  request itself arrived on a local dev host.

Requests without an `Origin` (the extension background, curl) are served normally.

## Source map

| File | Role |
|---|---|
| `src/index.ts` | entry: CORS, router dispatch, error mapping |
| `src/router.ts` | tiny method + `:param` router |
| `src/http.ts` | `ApiError`, JSON/CORS helpers, body parsing, dev-flag guard |
| `src/routes/account.ts` | `/me`, delete, X, email, usernames |
| `src/routes/social.ts` | friends, friend codes, blocks |
| `src/squads.ts`, `src/routes/squads.ts` | squads |
| `src/routes/presence.ts` | presence, feed, dev outbox |
| `src/routes/usage.ts`, `src/usage.ts` | anonymous usage reports: validation, daily counters, pruning |
| `src/users.ts`, `src/usernames.ts` | user rows, `Me`/`UserPreview`, username rules and holds |
| `src/cleanup.ts` | what the cron deletes: old sign-ins, rate limits and unused anonymous accounts |
| `src/sign-in.ts` | the end of every way of signing in, and moving an anonymous account into another |
| `src/oauth.ts`, `src/routes/oauth.ts` | Google, X and Bluesky sign-in |
| `src/saved.ts`, `src/curated.ts`, `src/follows.ts`, `src/routes/library.ts` | saved and curated games, profiles, Discover, following |
| `src/atproto/` | each user's AT Protocol account and its records (`docs/ATPROTO.md`) |
| `src/friends.ts`, `src/friend-codes.ts` | social graph logic |
| `src/email.ts` | email normalization, 6-digit codes, Email Service / dev outbox |
| `src/rate-limit.ts` | fixed-window limits in D1 (`rate_limits`, subjects stored as HMACs) |
| `src/presence.ts`, `src/game-url.ts`, `src/feed.ts`, `src/games.ts` | URL validation, feed assembly, the games Jamful knows and random picks |
| `src/x-account.ts`, `src/auth-x.ts`, `src/auth-jwt.ts`, `src/session.ts` | X OAuth (users.read tweet.read, no stored tokens), JWT |
| `migrations/0002_social_v2.sql` | v1 -> v2 schema upgrade (users rebuild, follow edges -> friendships/requests) |
| `migrations/0004_feedback.sql` | player feedback for developers, since dropped. The table is unused. |

## Production setup (owner)

1. Secrets: `JWT_SECRET`, `X_CLIENT_ID`, `X_CLIENT_SECRET` stay as they are. Delete the old ones:
   `wrangler secret delete X_REFRESH_TOKEN_ENC_KEY` and `X_REFRESH_TOKEN_ENC_KID`.
2. Email Service: onboard the sender domain (`wrangler email sending enable jamful.social`, or
   the dashboard) and wait for its DNS records (SPF/DKIM) to verify. The binding only allows
   `no-reply@jamful.social` as sender. Sending to arbitrary recipients needs a paid Workers plan.
3. Pushing `main` deploys the server and the website from Cloudflare Workers Builds. For the server it does the
   same as `bun run deploy`: dry-run build, then `migrate:production`, then deploy.
   Between the migrations and the deploy the old worker can't read `users`, so nearly everything fails: run
   them back to back. Approve some games in the same go, or Random game and squads have nothing to open.
   The `v2` Durable Object migration deletes `UserPresenceDO` and its storage. Afterwards
   delete the unused queue: `wrangler queues delete presence-events`.
4. After deploy, the old `graph-sync` queue has no producer or consumer. Delete it when
   convenient: `wrangler queues delete graph-sync`.
