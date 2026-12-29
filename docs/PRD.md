# Jamful PRD

A browser extension for playing small web games, alone or with friends. Screens, wording and behavior are in
`docs/DESIGN.md`, which wins over this file. The server, the privacy rules and the extension's permissions are
in `docs/API.md`.

## Principles

- Works with any web game, with nothing to integrate for its developer.
- Everything works without signing up. A Jamful account keeps it, and brings it to other browsers.
- Privacy first: no site access at install, no browsing history, saved games private, presence only for
  friends and only while visible.
- Works from the popup alone, with the popup closed for presence. Chrome, Firefox and Safari.

## What matters, in order

1. Playing a random game.
2. Saving the page you are on.
3. Seeing and filtering your saved games.
4. Friends: who is playing, and adding people.
5. Squads: up to five friends moving from game to game together.

Also: following people, curating games on a public profile, and Discover.

## Not part of it

Chat, anything about strangers, and a developer SDK.
