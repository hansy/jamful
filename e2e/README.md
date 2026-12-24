# Jamful end-to-end suite

API-level specs run with Playwright's test runner against the real worker (`wrangler dev`, local
D1) and the built extension's manifest. There are no UI or copy tests here, by decision: specs must
not drive the popup or library pages or assert on wording.

## Run

```sh
bun run test:e2e                     # from the repo root (installs e2e deps, then runs everything)
# or
cd e2e && bun install && bunx playwright test            # all specs
cd e2e && bunx playwright test tests/10-hidden-requests.spec.ts # one spec
```

Needs: Bun, Node 22+, `openssl`, the Playwright 1.64 Chromium build
(`~/Library/Caches/ms-playwright/chromium-1248`; nothing is downloaded), ports 8787, 8790, 8791,
9790, 9791, 4510, 3100 and 8443 free, and about 1.5 GB free disk. No Cloudflare account, no portless,
no real email.

`global-setup.ts` starts and stops everything:

| What | Where |
|---|---|
| E2E extension build (`bun run build:e2e`, `WXT_API_BASE_URL=http://127.0.0.1:8787`) | `apps/extension/.output/chrome-mv3-e2e` |
| API proxy (logs every request, injects faults) -> worker | `127.0.0.1:8787` |
| worker, dev flags on (outbox, insecure localhost URLs, relaxed limits) | `127.0.0.1:8790` |
| worker, all dev flags off (outbox 404, real rate limits) | `127.0.0.1:8791` |
| tiny game site (`/games/<slug>`) | `http://localhost:4510`, `http://127.0.0.1:4510` |
| website `vite dev` (`VITE_API_BASE_URL`, `VITE_EXTENSION_ID` set per run) | `127.0.0.1:3100` |
| TLS front for the website; Chromium maps `jamful.localhost` to it | `https://jamful.localhost` -> `127.0.0.1:8443` |

Workers use throwaway D1 state and per-run generated secrets; `apps/worker/.env.local` is not read.
The website is served on its real dev origin so `externally_connectable` works without portless.

Env knobs: `E2E_TMP` (scratch dir, default `$TMPDIR/jamful-e2e`), `E2E_SKIP_BUILD=1` (reuse the E2E
build), `E2E_NO_WEBSITE=1`, `E2E_HEADED=1`, `E2E_KEEP_TMP=1`, `E2E_ARTIFACTS` (screenshots,
default `e2e/artifacts`), `E2E_API_PORT` (when 8787 is taken).

## Layout

- `harness/aux-server.ts` API proxy (`/__e2e/log`, `/__e2e/mode`), game site, TLS front (Bun).
- `harness/jamful.ts` `JamUser` (profile + extension), API/outbox/proxy helpers.
- `tests/06-privacy-api` production manifest, dead E2E code, v1 stubs, private fields, rate limits.
- `tests/10-hidden-requests` blocked / invite_only / declined requests are indistinguishable to the sender.

