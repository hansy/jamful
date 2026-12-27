# Jamful Website

TanStack Start site for the Jamful homepage, public profiles, friend links, the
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
| `VITE_API_BASE_URL` | `https://api.jamful.social` | API origin for profiles and friend links. Local dev: `https://api.jamful.localhost`. |
| `VITE_EXTENSION_ID` | `inokkjgpmlfdlojccnpcopcdfoghgffa` | Extension the page messages. Set it to your unpacked build's id when testing locally. |

Both values are public and end up in the client bundle. Production builds need
neither if the defaults are right.

## Pages

| Path | What it is |
|---|---|
| `/` | Home. `public/popup.webp` is a stand-in for a real screenshot. |
| `/$username` | Public profile, from `GET /v2/people/:username`. |
| `/add/$code` | Friend link: the same page, with Accept. |
| `/signed-in` | Where a Google, X or Bluesky sign-in ends (`OAUTH_DONE_PATH`). |

`src/components/profile-page.tsx` holds the profile and friend link pages. Both are
read in the browser, so they render even when the API is down. What you are to a
person, and every action, goes to the extension by message
(`src/lib/extension.ts`); without it the page offers Add to Chrome. The
extension must list the site origin in `externally_connectable.matches`.

`/add` and `/signed-in` hold secrets in their addresses: they send
`Referrer-Policy: no-referrer` and `noindex`, and load no third-party resources.

A new page needs its name in the worker's `RESERVED_USERNAMES`.

## Server entry

`src/server.ts` is a custom TanStack Start server entry, and `wrangler.jsonc`
points `main` at it. It answers these paths with a styled static 404 (the
broken-link page under `/add`, the site 404 elsewhere), see
`src/lib/unsafe-path.ts`:

- `%22 %3C %3E %5E %60 %7B %7D` anywhere: TanStack Router would otherwise
  redirect them to themselves forever.
- Invalid percent-encoding (`%FF`, `%zz`, a lone `%`) anywhere: Start would
  otherwise answer a bare 400.
- Escaped control characters: the router strips them, which would turn a
  malformed code or username into a plausible one.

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
