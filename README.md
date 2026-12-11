# Jamful

Jamful is a browser extension for saving and organizing the web games you play
and seeing what your friends are playing. It works on any web game, and no
account is needed to start: likes, covers, tags and exact play time stay in the
browser, and play activity leaves only as an anonymous daily report you can turn off. An account is created only when you first use a friends feature.

See `docs/SOCIAL_V2_SPEC.md` for the current product and privacy rules.

## Apps

- `apps/website`: TanStack Start marketing/legal site and friend invite pages
  (`/add/$code`) at `jamful.localhost`. See `apps/website/README.md` for its
  environment variables.
- `apps/extension`: WXT Chrome extension.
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
  `packages/shared/src/social.ts`.
- `data/games.json` is the bundled game registry. Jamful works on any web game;
  the registry supplies names and icons for known games and a Discover list.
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
