# Jamful Website

TanStack Start site for the Jamful homepage, public profiles, the
page a sign-in ends on, privacy policy and terms.

## Development

```bash
bun run dev:website
```

The dev server runs through Portless at `https://jamful.localhost`.

## Environment

The site reads two build-time variables. Copy `.env.example` to `.env.local`
for local development.

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | `https://api.jamful.social` | API origin for profiles. Local dev: `https://api.jamful.localhost`. |
| `VITE_EXTENSION_ID` | `inokkjgpmlfdlojccnpcopcdfoghgffa` | Extension the page messages. Set it to your unpacked build's id when testing locally. |

Both values are public and end up in the client bundle. Production builds need
neither if the defaults are right.

## Pages

| Path | What it is |
|---|---|
| `/` | Home: see below. |
| `/u/$username` | Public profile, from `GET /people/:username`. |
| `/signed-in` | Where a Google, X or Bluesky sign-in ends (`OAUTH_DONE_PATH`). |

`src/components/profile-page.tsx` holds the profile page. It is
read in the browser, so it renders even when the API is down. What you are to a
person, and every action, goes to the extension by message
(`src/lib/extension.ts`); without it the page offers Add to Chrome. The
extension must list the site origin in `externally_connectable.matches`.

`/signed-in` holds a secret in its address: it sends `Referrer-Policy: no-referrer`
and `noindex`, and loads no third-party resources.

## Homepage

`src/home`. The words come from the server (`page.tsx`). Once the page has loaded, `live.tsx` adds a pretend browser
window with the extension's real popup, avatar studio and Games page in it. Nothing in it reaches the API:

- `browser.ts` stands in for the browser and Jamful's background: same messages, made-up people and games. It also
  plays out each section.
- `vite.config.ts` gives the extension's code that file in place of `wxt/browser`, and `covers.ts` in place of its
  `lib/covers`. So a change to the popup shows up here too: look at the homepage after one.
- Only `live.tsx` and what it imports may use the browser as they load. The rest also runs on the server.
- The router leaves a page's stylesheet behind on the next page, so links to and from the homepage load the whole page
  (`reloadDocument`).

### Clips

The gameplay clips are cut from the games' own trailers, so **each creator has to say yes first**. The repo is public.

- Waiting for a yes: `clips/<id>.mp4` and `<id>.jpg`, with the ids in `src/home/games.ts`. Git ignores the folder,
  and only the dev server shows them.
- Said yes: move both files to `public/clips` and commit them. Nothing else to change.

A game without a clip shows its name on a plain color. That is what a production build shows for all of them now.

### The font under the headline

`src/home/fonts/shantell-sans-tagline.woff2` is Shantell Sans (OFL) with only the letters of "(with the Jamful browser
extension)", at weight 700, bounce 30 and informality 60. To change those words, make it again with `subset-font`
from `@fontsource-variable/shantell-sans`.

### Decided (owner, 2026-12-29)

- The headline says it is a browser extension. The rest stays short, and says nothing about privacy.
- The widget stays in place while its screen changes with the scroll.
- The top has a background of muted buttons, the same strength everywhere, with nothing cleared or faded around words.
  No hover effect. They fade out on leaving the top.
- Every other section is one plain color, so nothing moves behind the words. It blends into the next with the scroll,
  and is done as the page stops.
- On phones only one part of the widget shows at a time.
- Scrolling is free, and the page can rest anywhere. But on phones and in narrow windows one push or swipe can't coast
  past a section: it is caught there for a moment, with the words clear of the widget, and the next one goes on.
  Forced stops at every section were tried and turned down.

## Server entry

`src/server.ts` is a custom TanStack Start server entry, and `wrangler.jsonc`
points `main` at it. It answers these paths with a styled static 404, see
`src/lib/unsafe-path.ts`:

- `%22 %3C %3E %5E %60 %7B %7D` anywhere: TanStack Router would otherwise
  redirect them to themselves forever.
- Invalid percent-encoding (`%FF`, `%zz`, a lone `%`) anywhere: Start would
  otherwise answer a bare 400.
- Escaped control characters: the router strips them, which would turn a
  malformed username into a plausible one.

Every other request goes straight to the default handler.

## Content and Metadata

- Page shell, header and footer are in `src/components/layout.tsx`.
- Colors and fonts in `src/styles.css` are the extension's tokens.
- Store listings other than Chrome's go in `STORE_URLS` in
  `src/lib/site-config.ts`.
- Site metadata is set in `src/routes/__root.tsx`.
- Product-level strings come from `packages/shared/src/index.ts`.

## Generated Assets

Regenerate website brand assets from the repo root:

```bash
bun run assets:brand
```

This updates the favicon, Apple touch icon and social image. The social image is referenced by Open Graph and Twitter meta tags.
