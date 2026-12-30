# Homepage mock

The next homepage, to try in a browser. It runs the extension's real popup, avatar studio and Games page inside a
pretend browser window, with the browser and the server faked in `src/browser.ts`. It is not the live website: that
is still `apps/website`.

From the root of the repo, after `bun install`:

```bash
apps/extension/node_modules/.bin/vite --config docs/design/homepage/vite.config.mjs
```

Then open http://localhost:8861. `?me=Wizard` picks the avatar.

## Clips

The gameplay clips are cut from the games' own trailers. They are not in the repo, because each creator has to say yes
first. They go in `public/clips` as `<id>.mp4` and `<id>.jpg`, with the ids in `src/games.ts`. Without them the games
are blank and everything else works.

## Before it goes live

- A yes from the creator of every game shown.
- Shantell Sans comes from Google Fonts here. The website should serve it itself.
- "Add to Chrome" and the links at the bottom go nowhere yet.

## Decided (owner, 2026-12-29)

- The headline says it is a browser extension. The rest stays short, and says nothing about privacy.
- The widget stays in place while its screen changes with the scroll.
- The background is muted buttons, the same strength everywhere, with nothing cleared or faded around words. No hover
  effect. Their color turns over with the scroll, from the bottom up, and is done as the page stops.
- On phones the page stops at every section with the words clear of the widget, and only one part of the widget shows at
  a time. In a narrow window one turn of a wheel or push on a trackpad goes one section.
