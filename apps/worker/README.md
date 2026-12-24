# Jamful API worker

Cloudflare Worker behind `https://api.jamful.social`. It serves the Social v2 API
(`/v2/*`, contract in `packages/shared/src/social.ts` and `room.ts`, spec in `docs/SOCIAL_V2_SPEC.md`)
and inert legacy v1 routes for extension 0.1.2.

Bindings: D1 `JAMFUL_D1`, Durable Object `ROOM` (`RoomDO`, one per game), rate limiter
`ROOM_LIMIT`, Email Service `EMAIL` (`send_email`).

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

### `.env.local`

`bun run dev:setup` creates `.env.local` from `.env.example` and fills in:

| Var | Value | Purpose |
|---|---|---|
| `JWT_SECRET` | generated | session signing |
| `EMAIL_HASH_KEY` | generated | HMAC of emails and email codes |
| `EMAIL_DEV_OUTBOX` | `1` | don't send email, store codes for `GET /v2/dev/outbox` |
| `ALLOW_INSECURE_GAME_URLS` | `1` | accept `http://localhost` / `http://127.0.0.1` presence URLs |
| `DEV_RELAX_RATE_LIMITS` | `1` | rate limits x100 for automated testing |
| `SITE_URL` | `https://jamful.localhost` | base of invite URLs |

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
curl -X POST http://127.0.0.1:8787/v2/me/email/start -H "Authorization: Bearer $TOKEN" \
  -H "Content-Type: application/json" -d '{"email":"me@example.com"}'
curl "http://127.0.0.1:8787/v2/dev/outbox?email=me@example.com"   # {"code":"123456"}
```

The outbox holds the latest code per address (verify or recovery) and returns 404 when
`EMAIL_DEV_OUTBOX` is off or nothing was sent.

## Scripts

| Script | What it does |
|---|---|
| `bun run test` | vitest + `@cloudflare/vitest-plugin` (Workers runtime, D1, DO) |
| `bun run typecheck` | `tsc` for `src/` and `test/` |
| `bun run build` | `wrangler deploy --dry-run` |
| `bun run cf-types` | regenerate `worker-configuration.d.ts` (reads `.env.example` for secret names) |
| `bun run migrate:local` | apply D1 migrations to the local database |

Tests pin every env value in `vitest.config.ts`, so `.env.local` does not affect them.

## Sessions

`Authorization: Bearer <jwt>`, HS256, `sub` = user id, 30-day expiry. `GET /v2/me` returns
a fresh 30-day token in the `X-Jamful-Access-Token` response header (exposed via CORS).
Clients should replace their stored token with it, so active users never expire. v1 tokens
(which also carry `xid`) are still accepted.

## Routes

Request and response types are in `packages/shared/src/social.ts` and `room.ts`. Errors are
`{ error, message }`.

| Route | Auth | Notes |
|---|---|---|
| `POST /v2/auth/anonymous` | none | `SessionResponse`. Rate limited per IP. |
| `GET /v2/me` | yes | `Me`, plus a refreshed token in `X-Jamful-Access-Token` |
| `PATCH /v2/me/settings` | yes | `{ friend_requests }` → `Me` |
| `DELETE /v2/me` | yes | Deletes the account. Feedback rows are kept with `user_id` set to NULL. |
| `POST /v2/auth/x/authorize-url`, `POST /v2/auth/x/token` | none / optional | X sign-in and linking |
| `POST /v2/me/email/start`, `POST /v2/me/email/verify` | yes | Email verification with a 6-digit code |
| `POST /v2/auth/email/start`, `POST /v2/auth/email/verify` | none | Sign in or sign up by email. A code is always sent. |
| `POST /v2/auth/oauth/start`, `POST /v2/auth/oauth/claim` | optional | Google or X sign-in, or adding one to the signed-in account |
| `GET /v2/auth/oauth/:provider/callback` | none | Where Google and X send the browser back |
| `GET /v2/usernames/check`, `PUT /v2/me/username` | yes | Username availability and rename |
| `GET /v2/friends`, `POST /v2/friends/requests`, `POST …/requests/:id/accept`, `POST …/requests/:id/decline`, `DELETE …/requests/:id`, `DELETE /v2/friends/:id` | yes | Friends and requests |
| `GET /v2/blocks`, `POST /v2/blocks`, `DELETE /v2/blocks/:id` | yes | Blocks |
| `GET /v2/invites/mine`, `POST /v2/invites/reset`, `POST /v2/invites/:code/accept` | yes | Invites |
| `GET /v2/invites/:code` | none | Public invite preview |
| `GET /v2/saved`, `POST /v2/saved`, `POST /v2/saved/remove` | yes | Your saved games, up to 100 changes at a time |
| `GET /v2/following`, `POST /v2/following`, `DELETE /v2/following/:userId`, `DELETE /v2/followers/:userId` | yes | Following |
| `POST /v2/presence`, `POST /v2/presence/stop` | optional | Start, renew or end a visit lease. Signed in with `share`, friends see it. |
| `GET /v2/room?url=` | optional (subprotocols) | WebSocket: who is in your room, and its chat |
| `POST /v2/reports` | yes | Report someone met in a room. Write-only. |
| `GET /v2/feed` | yes | Friends' shared presence |
| `POST /v2/feedback` | yes | `SendFeedbackRequest` → `{ ok: true }`. Write-only, no read route. |
| `POST /v2/usage` | none | `UsageReportRequest` → `{ ok: true }`. Anonymous daily stats, see below. |
| `GET /v2/dev/outbox?email=` | none | Local dev only. 404 elsewhere. |

### Feedback data

`POST /v2/feedback` with `{ url, text }`:

- `url` is validated and normalized exactly like presence: https only (localhost http only
  under the dev flag), origin + path, at most 512 characters.
- `text` handling:
  - line breaks are normalized to `\n`;
  - other control characters are removed;
  - the result is trimmed and must be 1 to 2000 characters, counted as code points.
    Longer text is rejected with 400, not truncated.
- Limited to 10 notes per user per hour.

Each note is stored in the `feedback` table (migration 0004) with these columns:

- `id`
- `user_id` (set to NULL on account deletion)
- `game_url`
- `registry_game_id` (the bundled registry id when the URL matches, else NULL)
- `text`
- `created_at`

There are indexes on `(game_url, created_at)` and `(registry_game_id, created_at)` for later
developer outreach.

## Rooms

See `packages/shared/src/room.ts` for the protocol and limits.

- One `RoomDO` per game: `g:<registry game URL>` when the page matches the registry, else
  `u:<normalized URL>`. It splits visitors into rooms of 25. Nobody is moved once placed.
- A person is present while they hold an unexpired lease or an open, non-hidden socket.
  Signed-out people get an id hashed from their visit id. The `sid` is never sent out.
- Expired leases are dropped whenever the object handles anything, with a daily alarm that
  also deletes all storage once nothing is left.
- Cost: a lease renewal is one row written, a message is one row written, pings are answered
  without waking the object, and presence and room requests are rate limited per IP
  (120 a minute) by the `ratelimits` binding, with no D1 writes.
- Shared presence goes straight to `presence_current`. The feed ignores rows older than the
  lease.

## Usage statistics

`POST /v2/usage` (no auth, `UsageReportRequest`) takes one anonymous report per browser per
finished UTC day. The worker adds it to per-day counters (migration 0005) and discards it. It
never reads the `Authorization` header and never logs the body or the IP; the per-IP limit
(120 an hour) stores only an HMAC of the IP for at most two days.

- `usage_game_daily` (day, game_key): `game_key` is `registry:<id>` for registry games, else the
  normalized URL. Counters: `players`, `new_players`, `weekly_players`, `monthly_players`,
  `returning_players`, `sessions`, play-time buckets `time_0_5` … `time_120_plus`, `likes_added`,
  `likes_removed`. Private and local URLs are dropped on arrival. Non-registry rows older than
  45 days are pruned unless that URL has had a calendar month with 5+ monthly players.
- `usage_install_daily` (day): `installs`, `weekly_installs`, `monthly_installs`, `playing_installs`.
- `usage_dim_daily` (day, dim, value): `count` per `library`, `tracked`, `browser`, `version` value.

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
Use `dim = 'tracked'` or `'browser'` the same way.

```sql
SELECT value AS library, SUM(count) AS install_days, ROUND(100.0 * SUM(count) / (SELECT SUM(count) FROM usage_dim_daily WHERE dim = 'library' AND day >= date('now', '-7 days')), 1) AS pct FROM usage_dim_daily WHERE dim = 'library' AND day >= date('now', '-7 days') GROUP BY value ORDER BY install_days DESC;
```

```sql
SELECT value AS version, SUM(count) AS install_days, ROUND(100.0 * SUM(count) / (SELECT SUM(count) FROM usage_dim_daily WHERE dim = 'version' AND day >= date('now', '-7 days')), 1) AS pct FROM usage_dim_daily WHERE dim = 'version' AND day >= date('now', '-7 days') GROUP BY value ORDER BY install_days DESC;
```

## Friend requests: hidden state

`friend_requests.hidden` (migration 0003) keeps blocks, `invite_only` and declines
invisible to the sender:

- A request becomes hidden in four cases:
  - it is sent to someone who has blocked the sender;
  - it is sent to someone who is `invite_only`;
  - the target declines it;
  - the target blocks the sender while the request is pending.
- The sender sees a hidden request exactly like a pending one. It keeps the same
  `outgoing` entry, `created_at` and order, can be cancelled, and counts toward the
  50-pending cap and the hourly limit. A repeat send is the usual no-op `{status:"sent"}`.
- The target never sees it: it is not in `incoming` or `pending_requests`. Accepting it
  returns 404 `not_found`, and declining it returns `ok` with no change.
- Unblocking or switching back to `anyone` never reveals or accepts it. The sender must
  cancel and resend.
- Crossed: if the target sends a request back, that is consent and both become friends.
  This holds while no block exists. A blocker can't send at all until they unblock.
- Blocking deletes the blocker's own outgoing request and the friendship. Account
  deletion and invite acceptance remove the request rows.

`/v2` routes that read a JSON body require `Content-Type: application/json`. Anything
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
| `src/routes/v2-account.ts` | anonymous sessions, `/v2/me`, settings, delete, X, email, usernames |
| `src/routes/v2-social.ts` | friends, requests, blocks, invites |
| `src/routes/v2-rooms.ts` | presence leases, room WebSocket, reports |
| `src/routes/v2-presence.ts` | feed, feedback, dev outbox |
| `src/routes/v2-usage.ts`, `src/usage.ts` | anonymous usage reports: validation, daily counters, pruning |
| `src/routes/v1.ts` | legacy stubs |
| `src/users.ts`, `src/usernames.ts` | user rows, `Me`/`UserPreview`, username rules and holds |
| `src/oauth.ts`, `src/routes/v2-oauth.ts` | Google and X sign-in |
| `src/saved.ts`, `src/follows.ts`, `src/routes/v2-library.ts` | saved games and following |
| `src/atproto/` | each user's AT Protocol account and its records (`docs/ATPROTO.md`) |
| `src/friends.ts`, `src/invites.ts` | social graph logic |
| `src/email.ts` | email normalization/HMAC, 6-digit codes, Email Service / dev outbox |
| `src/rate-limit.ts` | fixed-window limits in D1 (`rate_limits`, subjects stored as HMACs) |
| `src/presence.ts`, `src/feed.ts`, `src/games.ts` | URL validation, feed assembly, registry match |
| `src/room-do.ts`, `src/room-key.ts` | room Durable Object, and which one a URL belongs to |
| `src/chat-text.ts` | message cleaning and link detection |
| `src/x-account.ts`, `src/auth-x.ts`, `src/auth-jwt.ts`, `src/session.ts` | X OAuth (users.read tweet.read, no stored tokens), JWT |
| `migrations/0002_social_v2.sql` | v1 -> v2 schema upgrade (users rebuild, follow edges -> friendships/requests) |

## Production setup (owner)

1. Secrets: `wrangler secret put EMAIL_HASH_KEY` (long random string, e.g. `openssl rand -hex 32`;
   never change it, or every stored email hash stops matching). `JWT_SECRET`, `X_CLIENT_ID`,
   `X_CLIENT_SECRET` stay as they are. Delete the old ones:
   `wrangler secret delete X_REFRESH_TOKEN_ENC_KEY` and `X_REFRESH_TOKEN_ENC_KID`.
2. Email Service: onboard the sender domain (`wrangler email sending enable jamful.social`, or
   the dashboard) and wait for its DNS records (SPF/DKIM) to verify. The binding only allows
   `no-reply@jamful.social` as sender. Sending to arbitrary recipients needs a paid Workers plan.
3. Deploy order: `bun run deploy` (dry-run build, then `migrate:production`, then deploy).
   Between the migration and the deploy, the old worker's X sign-in and follow routes fail,
   so run them back to back.
   The `v2` Durable Object migration deletes `UserPresenceDO` and its storage. Afterwards
   delete the unused queue: `wrangler queues delete presence-events`.
4. After deploy, the old `graph-sync` queue has no producer or consumer. Delete it when
   convenient: `wrangler queues delete graph-sync`.
