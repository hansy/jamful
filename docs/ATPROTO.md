# AT Protocol

A player's saved and curated games, friends and follows are kept in their AT Protocol account as well as in
Jamful's own database. There are two kinds of account:

- **Their own**, on Bluesky or any other host, if they sign in with it or connect it. Jamful is a guest there.
- **One Jamful makes and runs for them** otherwise. They never see it and never need to know about it. This
  needs a server.

The two are set up separately. The owner chose on 2026-12-28 to start with people's own accounts and no server.
Until there is one:

- Players without an account of their own have none. Everything still works from Jamful's database.
- A follow or friend reaches AT Protocol only when both people have an account, because the record names the
  other person's. If the other person connects one later, it is added then.
- Adding the server later makes accounts for everyone who has none.

**Status:** people's own accounts are on in production since 2026-12-28. Signing in, saving, curating, and taking
both back were tested with a real Bluesky account from local dev. Follows and friends were only tested against the
official server software on one machine, and so was the server for players who have no account.

## What goes where

| What | Record type | Who can read it on AT Protocol |
| --- | --- | --- |
| Follows | `social.jamful.graph.follow` | Everyone. These are ordinary public records. |
| Curated games | `community.lexicon.bookmarks.bookmark` | Everyone. This is the community's shared bookmark format, so other apps can show them. |
| Saved games | `social.jamful.library.game` | Only the player, Jamful, and whoever runs the account's host |
| Friends | `social.jamful.graph.friend` | Only the player, Jamful, and whoever runs the account's host |

The definitions of the `social.jamful` ones are in `lexicons/`. Friends are private because `docs/DESIGN.md` says strangers must not be
able to see who someone's friends are.

Saved games and friends sit in a private "space" (`social.jamful.private`, key `self`). Three things to know
about spaces:

- They went into public beta on 2026-12-01 and can still change. Jamful's database holds its own full copy, so a
  change there can't lose anything.
- They are private, **not encrypted**. Whoever runs the server can read them.
- They need the official server, `@atproto/pds`, version 0.7.3 or later. That is the version this was tested on.
  If someone's own host has no spaces, their saved games and friends stay in Jamful's database only.

An account's identifier (DID) and every handle it has had are public for good, even after the
player deletes their account. The username is part of the handle.

## How it works

1. The database is what Jamful reads and writes. Each change also marks the record as out of date, in the same
   transaction (`src/atproto/changes.ts`).
2. Right after the response goes out, `syncAccount` (`src/atproto/sync.ts`) makes the account if there isn't
   one, then brings the marked records in line.
3. Anything that fails stays marked. A job every 5 minutes tries it again, waiting longer each time, up to 6 hours.

So a player never waits for the AT Protocol server, and nothing breaks for them while it is down.

It only goes one way, from Jamful to AT Protocol. If someone changes Jamful's records in their own account with
another app, Jamful doesn't notice.

For the accounts Jamful runs:

- **When accounts are made:** never for an anonymous account. Otherwise once a player has signed up and picked a username, or an hour after signing up if
  they haven't.
- **Handles:** `alice` becomes `alice.<handle domain>`. Usernames follow the rules for handles
  (`USERNAME_PATTERN`), so the two are the same, unless the server has that one taken or reserved. Then it gets
  four digits.
- **Email:** the server insists on an address, and it never gets the player's real one. Each account gets a
  made-up one at `users.jamful.social`, which must never receive mail.
- **Deleting an account** deletes it on the AT Protocol server too, along with other people's follow and
  friend records that name it.

For people's own accounts:

- **What Jamful may do** is limited to writing follows and bookmarks, and its own private space. It can't post,
  read messages or see anything else private. The person sees that list when they agree.
- **Connecting one** to an existing Jamful account moves the records there and deletes the account Jamful ran.
  Friends' and followers' records are changed to name the new one.
- **Disconnecting**, or deleting the Jamful account, takes out Jamful's follows, the bookmarks Jamful made and
  the private space, then gives up access. Bookmarks from other apps are left alone. After disconnecting, Jamful
  makes an account for them again, if it runs a server.
- **When access ends**, because the person removed it or didn't use Jamful for a long time, everything keeps
  working from Jamful's database. Signing in with Bluesky again brings the account up to date.
- Jamful never has the password. It keeps a token, encrypted with `ATPROTO_ACCOUNT_KEY`.

## Setting up people's own accounts

Two settings, each with `wrangler secret put` in `apps/worker`. There is nothing to register and nothing to pay.

| Name | Value |
| --- | --- |
| `ATPROTO_ACCOUNT_KEY` | `openssl rand -hex 32` |
| `ATPROTO_CLIENT_KEY` | Run the command below in `apps/worker` and use the whole line it prints. |

```bash
bun -e 'import {JoseKey} from "@atproto/jwk-jose"; console.log(JSON.stringify((await JoseKey.generate(["ES256"], "jamful")).privateJwk))'
```

`API_URL` in `wrangler.jsonc` is part of the name other servers know Jamful by. Changing it makes everyone who
signed in with Bluesky do it again.

**In local dev** it works against the real Bluesky with no `ATPROTO_CLIENT_KEY`: `bun run dev:setup` sets
`API_URL` to `http://127.0.0.1:8787`, and AT Protocol hosts accept such an address without a key.

## Setting up the server

Only for giving accounts to players who have none. These steps need the owner. Do them in this order.

1. **Pick the server's domain.** It should be separate from `jamful.social`, and it is hard to change later,
   because every account points to it.
2. **Run the server.** It can't run on Cloudflare Workers: it needs a small always-on machine with a disk
   (Ubuntu, 1 GB of memory, 20 GB of disk, ports 80 and 443 open). Follow the
   [official instructions](https://github.com/bluesky-social/pds). Then:
   - keep invite codes required, or anyone can make accounts on it;
   - set `PDS_SERVICE_HANDLE_DOMAINS` to the handle domain with a dot in front, such as `.jamful.social`;
   - back up the disk every day to somewhere else.
3. **Handles.** For handles like `alice.jamful.social`, add a wildcard DNS record (`*`) for `jamful.social`, and
   a Worker route for `*.jamful.social/.well-known/atproto-did` to `jamful-api`. The Worker already answers it.
   Names that already have their own DNS record, such as `api`, are not affected.
4. **Settings**, each with `wrangler secret put` in `apps/worker`:

   | Name | Value |
   | --- | --- |
   | `ATPROTO_PDS_URL` | The server's address, such as `https://pds.example.com` |
   | `ATPROTO_PDS_ADMIN_PASSWORD` | `PDS_ADMIN_PASSWORD` from the server |
   | `ATPROTO_HANDLE_DOMAIN` | `jamful.social` |
   | `ATPROTO_ACCOUNT_KEY` | Already set above. Keep the same one. |

5. **Ask the relays** (the services that pass public records around the network) about their limit on accounts
   from new servers before opening sign-ups widely. Going over it delays public follows showing up elsewhere. It
   doesn't affect Jamful.
6. Publish the definitions in `lexicons/`, which needs a DNS record for `jamful.social`. Other apps need this to
   understand the records. Jamful doesn't.

### Never lose these

| What | If it is lost |
| --- | --- |
| `ATPROTO_ACCOUNT_KEY` | Jamful can't open the account passwords it stored. Each has to be reset with the server's admin password. People with their own account have to sign in again. |
| `ATPROTO_CLIENT_KEY` | People with their own account have to sign in with it again. |
| The server's `PDS_PLC_ROTATION_KEY` | Nobody can move or fix the accounts' identities, ever. |
| The server's disk | The accounts' own signing keys are on it. The records themselves can be rebuilt from the database. |

Keep the keys in a password manager, apart from the server and its backups.

## Signing in with Google, X and Bluesky

Players can sign in with Google, X, Bluesky or email. An account can have all four.

- **Google:** in Google Cloud, make an OAuth client of the type "Web application". The redirect address is
  `https://api.jamful.social/auth/oauth/google/callback`. Set `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET`.
  Dev has a client of its own, with `http://127.0.0.1:8787` in place of `https://api.jamful.social`.
- **X:** in the X developer portal, add `https://api.jamful.social/auth/oauth/x/callback` to the app. Set
  `X_CLIENT_ID` and `X_CLIENT_SECRET`. Dev has an app of its own here too. X charges for each profile it hands over, and every sign-in needs one:
  $0.010 each on its [price list](https://docs.x.com/x-api/getting-started/pricing) on 2026-12-24. Google
  sign-in has no such charge.
- **Bluesky**, or any other AT Protocol host: nothing to register. Only the two settings above. It has no charge.

Leave the settings empty to keep one of them off.

The steps, in `src/oauth.ts`:

1. The extension makes a secret, sends its hash to `/auth/oauth/start` (with the handle, for an AT Protocol account that isn't on Bluesky's own host), and opens the address it gets back
   in a tab.
2. The provider sends the tab to the callback, which checks who it is and moves on to
   `jamful.social/signed-in#flow=…&code=…`, or `#error=cancelled` or `#error=failed`.
3. The extension reads the code from that page and sends it with its secret to `/auth/oauth/claim`, which
   signs it in. An anonymous account in that browser becomes the Jamful account, or goes into it (`docs/API.md`). The code alone is no use to anyone else, and it works once.

No new browser permission is needed.

A Gmail or Google Workspace address is stored, as with email sign-in, and if it already has an account, Google
signs in to that one. Google doesn't guarantee who owns any other address, so those aren't stored, and if one
already has an account the person has to use email.
