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
- The top has a background of muted buttons, the same strength everywhere, with nothing cleared or faded around words. No
  hover effect. They fade out on leaving the top.
- Every other section is one plain color, so nothing moves behind the words. It blends into the next with the scroll, and
  is done as the page stops.
- On phones only one part of the widget shows at a time.
- Scrolling is free, and the page can rest anywhere. But on phones and in narrow windows one push or swipe can't coast
  past a section: it is caught there for a moment, with the words clear of the widget, and the next one goes on.
  Forced stops at every section were tried and turned down.
