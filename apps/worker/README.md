# Jamful API worker

Cloudflare Worker behind `https://api.jamful.social`. It serves the API
(routes and rules in `docs/API.md`).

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
| `bun run build` | `wrangler deploy --dry-run` |
| `bun run cf-types` | regenerate `worker-configuration.d.ts` (reads `.env.example` for secret names) |
| `bun run migrate:local` | apply D1 migrations to the local database |

## Usage statistics

The game counts of `POST /usage` (`docs/API.md` 3.8) are in `usage_game_daily` (day, game_key), where `game_key` is the
normalized URL. In use are `weekly_players`, `returning_players` (of those, who also played the week before),
`likes_added` and `likes_removed`. Private and local URLs are dropped on arrival. Rows older than 45 days are pruned unless
the game is in `games` or that URL has had 5 weekly players in a calendar month. The other columns, and
`usage_install_daily` and `usage_dim_daily`, are from the daily reports there were before, and no longer filled.

A browser counts once per game per ISO week (Monday to Sunday, UTC), so sum `weekly_players` over one week, never
across weeks. The Monday of a day's week is `date(day, 'weekday 0', '-6 days')`.

Run any query below with:

```sh
bunx wrangler d1 execute JAMFUL_D1 --remote --command "<query>"
```

Players per game, per week.

```sql
SELECT date(day, 'weekday 0', '-6 days') AS week, game_key, SUM(weekly_players) AS weekly_players FROM usage_game_daily WHERE day >= date('now', 'weekday 0', '-55 days') GROUP BY week, game_key ORDER BY week DESC, weekly_players DESC;
```

Games Jamful hasn't approved that people save or play, last 28 days.

```sql
SELECT game_key, SUM(weekly_players) AS player_weeks, SUM(likes_added) - SUM(likes_removed) AS saves FROM usage_game_daily WHERE day >= date('now', '-28 days') AND game_key NOT IN (SELECT url FROM games WHERE status = 'approved') GROUP BY game_key ORDER BY player_weeks DESC, saves DESC LIMIT 50;
```

Week-over-week retention: players this week who also played last week, divided by last week's
players. The current week is partial; read the row for the last full week.

```sql
WITH w AS (SELECT game_key, date(day, 'weekday 0', '-6 days') AS week, SUM(weekly_players) AS players, SUM(returning_players) AS returned FROM usage_game_daily WHERE day >= date('now', 'weekday 0', '-55 days') GROUP BY game_key, week) SELECT cur.week, cur.game_key, prev.players AS last_week_players, cur.returned, ROUND(1.0 * cur.returned / prev.players, 2) AS retention FROM w cur JOIN w prev ON prev.game_key = cur.game_key AND prev.week = date(cur.week, '-7 days') WHERE prev.players >= 5 ORDER BY cur.week DESC, retention DESC;
```

## CORS

`Access-Control-Allow-Origin` is echoed only for these origins:

- the `SITE_URL` origin;
- `chrome-extension://`, `moz-extension://` and `safari-web-extension://` origins;
- `http(s)://localhost`, `127.0.0.1`, `[::1]` and `*.localhost` origins, but only when the
  request itself arrived on a local dev host.

Requests without an `Origin` (the extension background, curl) are served normally.

## Production

- Pushing `main` deploys the server and the website from Cloudflare Workers Builds. For the server that is the same as
  `bun run deploy`: a dry-run build, the migrations, then the deploy.
- Secrets are listed in `wrangler.jsonc`. Set one with `wrangler secret put`.
- Email goes out through Cloudflare Email Service, only as `no-reply@jamful.social`.
- Never change a migration that has run. These tables are left from earlier versions and nothing uses them: `blocks`,
  `hidden_follows`, `friend_requests`, `invites` and `feedback`, and the columns `users.friend_request_policy` and
  `presence_current.join_url`.
- Left to delete: the secrets `X_REFRESH_TOKEN_ENC_KEY` and `X_REFRESH_TOKEN_ENC_KID`, and the queues `presence-events`
  and `graph-sync`.
