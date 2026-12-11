# Jamful API worker

Cloudflare Worker behind `https://api.jamful.social`. It serves the Social v2 API
(`/v2/*`, contract in `packages/shared/src/social.ts`, spec in `docs/SOCIAL_V2_SPEC.md`)
and inert legacy v1 routes for extension 0.1.2.

Bindings: D1 `JAMFUL_D1`, Durable Object `USER_PRESENCE` (`UserPresenceDO`), queue
`presence-events` (producer + consumer), Email Service `EMAIL` (`send_email`).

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

`X_CLIENT_ID` / `X_CLIENT_SECRET` are only needed for X sign-in. Existing values are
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
| `bun run test` | vitest + `@cloudflare/vitest-plugin` (Workers runtime, D1, DO, queues) |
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

Request and response types are in `packages/shared/src/social.ts`. Errors are
`{ error, message }`.

| Route | Auth | Notes |
|---|---|---|
| `POST /v2/auth/anonymous` | none | `SessionResponse`. Rate limited per IP. |
| `GET /v2/me` | yes | `Me`, plus a refreshed token in `X-Jamful-Access-Token` |
| `PATCH /v2/me/settings` | yes | `{ friend_requests }` → `Me` |
| `DELETE /v2/me` | yes | Deletes the account. Feedback rows are kept with `user_id` set to NULL. |
| `POST /v2/auth/x/authorize-url`, `POST /v2/auth/x/token` | none / optional | X sign-in and linking |
| `POST /v2/me/email/start`, `POST /v2/me/email/verify` | yes | Email verification with a 6-digit code |
| `POST /v2/auth/email/start`, `POST /v2/auth/email/verify` | none | Account recovery by email |
| `GET /v2/usernames/check`, `PUT /v2/me/username` | yes | Username availability and rename |
| `GET /v2/friends`, `POST /v2/friends/requests`, `POST …/requests/:id/accept`, `POST …/requests/:id/decline`, `DELETE …/requests/:id`, `DELETE /v2/friends/:id` | yes | Friends and requests |
| `GET /v2/blocks`, `POST /v2/blocks`, `DELETE /v2/blocks/:id` | yes | Blocks |
| `GET /v2/invites/mine`, `POST /v2/invites/reset`, `POST /v2/invites/:code/accept` | yes | Invites |
| `GET /v2/invites/:code` | none | Public invite preview |
| `POST /v2/presence/heartbeat`, `POST /v2/presence/stop`, `GET /v2/feed` | yes | Presence and feed |
| `POST /v2/feedback` | yes | `SendFeedbackRequest` → `{ ok: true }`. Write-only, no read route. |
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
| `src/index.ts` | entry: CORS, router dispatch, error mapping, queue consumer |
| `src/router.ts` | tiny method + `:param` router |
| `src/http.ts` | `ApiError`, JSON/CORS helpers, body parsing, dev-flag guard |
| `src/routes/v2-account.ts` | anonymous sessions, `/v2/me`, settings, delete, X, email, usernames |
| `src/routes/v2-social.ts` | friends, requests, blocks, invites |
| `src/routes/v2-presence.ts` | heartbeat/stop, feed, dev outbox |
| `src/routes/v1.ts` | legacy stubs |
| `src/users.ts`, `src/usernames.ts` | user rows, `Me`/`UserPreview`, username rules and holds |
| `src/friends.ts`, `src/invites.ts` | social graph logic |
| `src/email.ts` | email normalization/HMAC, 6-digit codes, Email Service / dev outbox |
| `src/rate-limit.ts` | fixed-window limits in D1 (`rate_limits`, subjects stored as HMACs) |
| `src/presence.ts`, `src/feed.ts`, `src/games.ts` | URL validation, feed assembly, registry match |
| `src/user-presence-do.ts`, `src/presence-events.ts` | presence Durable Object and queue consumer |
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
4. After deploy, the old `graph-sync` queue has no producer or consumer. Delete it when
   convenient: `wrangler queues delete graph-sync`.
