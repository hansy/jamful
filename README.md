# Jamful

Jamful is a browser extension for playing small web games. Random game opens one on its own site, you can
save the ones you like, see what friends are playing, move from game to game
with them in a squad, follow people and curate games on a public profile. Nothing needs signing up. A
Jamful account keeps it all and brings it to other browsers.

`docs/DESIGN.md` has the approved screens and decisions. Read it before working on Jamful; where other
documents disagree with it, it wins. `docs/API.md` has the privacy rules and the server, and
`docs/ATPROTO.md` accounts and sign-in.

## Apps

- `apps/website`: TanStack Start homepage, legal pages, public profiles at
  `jamful.localhost`. See `apps/website/README.md` for its
  environment variables.
- `apps/extension`: WXT extension for Chrome, Firefox and Safari.
- `apps/worker`: Cloudflare Worker API. Its README has the seed and bot scripts
  for trying friends and squads locally.
- `packages/avatar`: the avatars and how they are drawn.
- `packages/shared`: product strings, limits and the API contract. `packages/extension-core` and
  `packages/extension-api` are the extension's logic without a browser, and its API client.
- `data`: the owner's list of games and their covers. `scripts/fetch-curated-covers.ts` fetches the covers.

## Common commands

```bash
bun install
bun run dev:website     # https://jamful.localhost
bun run dev:worker      # https://api.jamful.localhost
bun run dev:extension
bun run typecheck
```

Pushing `main` deploys the server and the website to production.

## Tests

**Only end-to-end and fuzz tests** (owner, 2026-12-30). Do not add unit, integration, UI or copy tests, or tools for
them, however small. An end-to-end test runs what people get: a real build, the real server, a real browser. A fuzz test
throws many random inputs at the real code and looks for what breaks. To check something else while working, use a
throwaway script and don't commit it.

```bash
bun run test:e2e      # builds the extension for each store and checks what is in it (e2e/)
bun run fuzz:avatar   # builds a page that tries random outfits for parts that collide (packages/avatar/fuzz/)
```

## Shared data

- Product copy and metadata live in `packages/shared/src/index.ts`.
- The API contract (shared by the worker, extension and website) lives in
  `packages/shared/src/social.ts`, with `squad.ts` and `presence.ts` beside it.
- The games Jamful knows are in the `games` table of the server's database. Random game and squads
  show only the ones with status `approved`, which only the owner sets. Migration 0009 adds the first
  list, from `data/games.json`, with nothing approved. `seed:local` approves most of it on your computer.

## Brand and store assets

Extension icons, the website's favicon and social image, and the Chrome Store
promo tiles are generated from:

```bash
bun run assets:brand
```

It draws the avatars in Playwright's Chromium, installed by `e2e/`
(`cd e2e && bun install`).

Chrome Store listing copy lives in `apps/extension/store/listing.json`. To build
the upload zip:

```bash
WXT_API_BASE_URL=https://api.jamful.social bun run zip:extension
```

Before uploading a new Chrome Store package, bump the extension version:

```bash
bun run version:extension
```

This checks for extension-shipped changes and bumps `apps/extension/package.json`.
The default bump is patch. Use `-- --minor`, `-- --major`, or `-- --force` when
needed:

```bash
bun run version:extension -- --minor
bun run version:extension -- --force
```

To bump and build the Chrome upload zip in one command:

```bash
bun run release:extension
```

Firefox and Safari have their own. Both take their settings from `apps/extension/.env.production`:

```bash
bun run zip:extension:firefox      # the package, and the source code Mozilla rebuilds it from
bun run archive:extension:safari   # the Mac app around the extension, for Xcode's Organizer
```

What to fill in at each store, and what Apple still needs, is in `apps/extension/store/README.md`.
