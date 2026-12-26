# Jamful

Jamful is a browser extension for hopping between small web games. Next takes you to
another game on its own site, you see who else is on it, and you can chat with them.
Liking, Next and reading chat need no account.

**The design is changing.** `docs/DESIGN.md` has the approved screens and decisions. Read it
before working on Jamful: it drops chat, and adds squads, following, curated games, Discover and
public profiles. The server has all of that except squads. The extension and website still work the
old way described above.

See `docs/SOCIAL_V2_SPEC.md` for how the current extension works and its privacy rules, and
`docs/ATPROTO.md` for accounts and sign-in. Where they disagree with `docs/DESIGN.md`, the design wins.

## Apps

- `apps/website`: TanStack Start marketing/legal site and friend invite pages
  (`/add/$code`) at `jamful.localhost`. See `apps/website/README.md` for its
  environment variables.
- `apps/extension`: WXT extension for Chrome, Firefox and Safari.
- `apps/worker`: Cloudflare Worker API.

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
  `packages/shared/src/social.ts`; rooms, chat and presence in `room.ts` beside it.
- `data/games.json` is the bundled game registry. Jamful works on any web game;
  the registry is what Next picks from. Rows with `is_up: 0` are skipped.
- After editing `data/games.json`, run:

```bash
bun run registry
```

This regenerates `data/registry.v1.json`, which is bundled by the extension and
used by the worker.

## Brand and Store Assets

Homepage graphics, favicons, extension icons, social images, and Chrome Store
draft images are generated from:

```bash
bun run assets:brand
```

Chrome Store listing copy lives in `apps/extension/store/listing.json`. To build
the upload zip:

```bash
WXT_API_BASE_URL=https://api.jamful.social bun run zip:extension
```

Before uploading a new Chrome Store package, bump the extension version:

```bash
bun run version:extension
```

This regenerates `data/registry.v1.json`, checks for extension-shipped changes
including bundled game list changes, and bumps `apps/extension/package.json`.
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
