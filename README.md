# Jamful

Jamful is a browser extension for playing small web games. Random game opens one on its own site, you can
save the ones you like, and with an account you can see what friends are playing, move from game to game
with them in a squad, follow people and curate games on a public profile. Random game, saving and the avatar
studio need no account.

`docs/DESIGN.md` has the approved screens and decisions. Read it before working on Jamful; where other
documents disagree with it, it wins. `docs/SOCIAL_V2_SPEC.md` has the privacy rules and the server, and
`docs/ATPROTO.md` accounts and sign-in.

## Apps

- `apps/website`: TanStack Start homepage, legal pages, public profiles and friend
  links at `jamful.localhost`. See `apps/website/README.md` for its
  environment variables.
- `apps/extension`: WXT extension for Chrome, Firefox and Safari.
- `apps/worker`: Cloudflare Worker API. Its README has the seed and bot scripts
  for trying friends and squads locally.
- `packages/avatar`: the avatars and how they are drawn.

## Common Commands

```bash
bun install
bun run dev:website
bun run dev:worker
bun run dev:extension
bun run typecheck
```

The website dev script uses Portless, so the local site is available at
`https://jamful.localhost`.

## Shared Data

- Product copy and metadata live in `packages/shared/src/index.ts`.
- The v2 API contract (shared by the worker, extension and website) lives in
  `packages/shared/src/social.ts`, with `squad.ts` and `presence.ts` beside it.
- The games Jamful knows are in the `games` table of the server's database. Random game and squads
  show only the ones with status `approved`, which only the owner sets. Migration 0009 adds the first
  list, from `data/games.json`, with nothing approved. `seed:local` approves most of it on your computer.

## Brand and Store Assets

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

Firefox uses a separate package:

```bash
WXT_API_BASE_URL=https://api.jamful.social bun run zip:extension:firefox
```

Safari can be built with WXT, but publishing requires Apple's Xcode Safari Web
Extension wrapper and App Store Connect flow:

```bash
WXT_API_BASE_URL=https://api.jamful.social bun run build:extension:safari
```
