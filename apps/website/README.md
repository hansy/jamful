# Jamful Website

TanStack Start site for the Jamful homepage, friend invite links, privacy
policy, and terms.

## Development

```bash
bun run dev:website
```

The dev server runs through Portless at `https://jamful.localhost`.

## Environment

The invite page reads two build-time variables. Copy `.env.example` to
`.env.local` for local development.

| Variable | Default | Purpose |
|---|---|---|
| `VITE_API_BASE_URL` | `https://api.jamful.social` | API origin for `GET /v2/invites/:code`. Local dev: `https://api.jamful.localhost`. |
| `VITE_EXTENSION_ID` | `inokkjgpmlfdlojccnpcopcdfoghgffa` | Extension the page messages. Set it to your unpacked build's id when testing locally. |

Both values are public and end up in the client bundle. Production builds need
neither if the defaults are right.

## Invite links: `/add/$code`

`src/routes/add.$code.tsx` renders the page; the logic lives in
`src/components/invite-page.tsx`, `src/lib/invite-api.ts` and
`src/lib/extension-bridge.ts`.

1. The server renders a loading state. The invite is never fetched on the
   server, so the page renders even when the API is down.
2. In the browser, the page fetches `GET /v2/invites/:code` (no cookies, no
   referrer) and pings the extension with `{ type: "jamful:ping" }` through
   `chrome.runtime.sendMessage(VITE_EXTENSION_ID, ...)`.
3. If the extension answers, **Accept invite** pings again and then sends
   `{ type: "jamful:accept-invite", code }`. The extension creates an account
   if needed and replies with `ExternalAcceptInviteResponse`.
4. If `chrome.runtime` is missing (no extension, or not a Chromium browser) or
   the extension does not answer, the page shows the Chrome Web Store link and
   asks the user to reopen the link after installing.

The route sends `Referrer-Policy: no-referrer` and `X-Robots-Tag: noindex`, and
loads no third-party resources. Avatars are generated locally instead of
loading remote profile images.

The extension must list the site origin in `externally_connectable.matches`
for `chrome.runtime` to exist on the page.

Malformed codes (anything outside `[A-Za-z0-9_-]{1,128}`) and a bare `/add`
render the "This invite link doesn't work" state with a 404, without calling
the API.

## Server entry

`src/server.ts` is a custom TanStack Start server entry, and `wrangler.jsonc`
points `main` at it. It answers these paths with a styled static 404 (the
invite not-found page under `/add`, the site 404 elsewhere), see
`src/lib/unsafe-path.ts`:

- `%22 %3C %3E %5E %60 %7B %7D` anywhere: TanStack Router would otherwise
  redirect them to themselves forever.
- Invalid percent-encoding (`%FF`, `%zz`, a lone `%`) anywhere: Start would
  otherwise answer a bare 400.
- Escaped control characters under `/add`: the router strips them, which would
  turn a malformed code into a plausible one.

Every other request goes straight to the default handler.

## Content and Metadata

- Shared header, footer and page shell live in `src/components`.
- The homepage demo (sample games, people and chat) lives in
  `src/components/demo`. It is server-rendered as a first frame and then run by
  `controller.ts` on the DOM.
- Store listings other than Chrome's go in `STORE_URLS` in
  `src/lib/site-config.ts`.
- Pages live in `src/routes`.
- Site metadata is set in `src/routes/__root.tsx`.
- Product-level strings come from `packages/shared/src/index.ts`.

## Generated Assets

Regenerate website brand assets from the repo root:

```bash
bun run assets:brand
```

This updates the favicon, Apple touch icon, extension preview image and social
image. The social image is referenced by Open Graph and Twitter meta tags.
