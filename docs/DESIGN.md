# Jamful design

The approved design for the extension and profile pages, as of 2026-12-24. **It is not built yet.** Where this
file disagrees with the code, `docs/SOCIAL_V2_SPEC.md` or `docs/PRD.md` about what
Jamful shows or does, this file wins. The privacy rules in `SOCIAL_V2_SPEC.md` still apply,
except where "Who sees what" below changes them.

The pictures in `docs/design/` are copies of the "Map" and "Pages" tabs of the
[Jamful flows canvas](https://claude.ai/artifact/JzpFuAxcu6KZqRLarAKgNx), which only the
project owner can open. If the canvas changes, update the pictures and this file together.

## Map

The main way through each part, starting from Home. The rest of this file has every state.

![Map of the main screens, joined by arrows](design/map.webp)

## What matters, in order

1. Playing a random game
2. Saving the page you are on
3. Seeing and filtering your saved games
4. Friends: who is playing, and adding people
5. Squads: exploring games together with friends you invite

Following people was added after this list was made and has no place in the order yet.

## Rules

- The popup is the main navigation. Full pages are for content: your games, and people's profiles.
- Each screen has one lead thing. Reach everything else through icons.
- Labels only. The interface never explains itself in sentences.
- Do not add features that are not in this file without asking the owner.
- Everything must work from the popup alone, with no side panel. Safari is supported from day one.
- Presence works with the popup closed.
- Random game, saving and saved games need no account. Friends, squads and following do.

## Dropped, do not bring back

- Chat of any kind, and with it muting and reporting. The worry was spam.
- Anything about strangers on the same page, including a count of them.
- Tabs in the popup header. The two tabs on the Games page are fine.
- Profiles inside the popup, and any sign of what the people you follow are playing.
- The Discover page and Recently played.
- The characters, the hop animation and the black-and-white look.
- "Stayed" or catching up in a squad.

## Who sees what

Following is one way and needs no approval. Anyone can follow anyone. Being friends includes
everything following gives, and two people following each other are not friends.

| | Anyone | Follower | Friend |
| --- | --- | --- | --- |
| Open their profile page | Yes | Yes | Yes |
| See their saved games | Yes | Yes | Yes |
| Their games appear in your Friends & following tab | No | Yes | Yes |
| See what they are playing | No | No | Yes |
| Invite them to a squad | No | No | Yes |

- Hidden stops friends seeing what you are playing. It does not hide your saved games.
- Share, in a game's menu, hides that one game from everyone when off.
- "Who can add me" is about friend requests only. It does not stop people following you.
- You can remove or block a follower.
- How long you have played a game is only ever shown to you.

Saved games never leave the browser today. For this they have to be stored on the server, for
people with an account only. Before that ships, `SOCIAL_V2_SPEC.md` section 2 and the website's
privacy page, which both promise otherwise, have to be rewritten.

## What the code still has

The code is from before this design. It still has the character look, page chat with its mute and
report features, and the list of people on the same page. Squads, following and profile pages do
not exist yet, in the extension, on the server or on the website.

The look to return to is in commit `158b786`. Take sizes, colours, wording and components from
there, for example `git show 158b786:apps/extension/entrypoints/popup/home-view.tsx`. That
commit still has Discover and Recently played, and has no Random game button or squads.

Pushing `main` deploys the server and website to production.

## Look

Dark, with one amber accent. Inter for text, Space Grotesk for the name and page titles. The full
token list is `apps/extension/assets/tailwind.css` in `158b786`. The main ones:

| Use | Value |
| --- | --- |
| Background | `#0c0c0e` |
| Cards, bottom bar | `#17171a` |
| Menus, sheets | `#1f1f23` |
| Buttons | `#232327` |
| Lines | `#3f3f46` |
| Text | `#f4f4f5`, soft `#d4d4d8`, muted `#a1a1aa` |
| Accent | `#f5a524`, text on it `#1a1205`, quiet tint `#2a2210` |
| Playing or visible | `#22c55e` |
| Errors, destructive | `#f87171` |
| Corners | cards 18px, game tiles 14px, menus 16px, buttons fully round |

- People are circles with their first letter, in a colour that stays the same for each name.
- The popup is 380 × 572px. Buttons and icons have a 44px target.
- The squad bobs as it walks and the ground moves under it. Both stop under
  `prefers-reduced-motion`.

## Players

![Player states](design/players-1-player-states.webp)

## Home

From top to bottom:

- Header: logo and "Jamful", the Games icon, your avatar.
- The page you are on, with Save or Saved. Not shown on a new tab.
- Friends, playing first, with Play to open the same game. The icon beside the heading opens Add
  friends, with a count of waiting requests.
- The squad line, always shown. Alone, it is you and an empty + circle.
- Random game, in its own bar at the bottom.

|   |   |   |
| --- | --- | --- |
| **On a game**<br>![Home: On a game](design/home-1-on-a-game.webp) | **Saved**<br>![Home: Saved](design/home-2-saved.webp) | **Unsaved**<br>![Home: Unsaved](design/home-3-unsaved.webp) |
| **New tab**<br>![Home: New tab](design/home-4-new-tab.webp) | **Nobody playing**<br>![Home: Nobody playing](design/home-5-nobody-playing.webp) | **No friends yet**<br>![Home: No friends yet](design/home-6-no-friends-yet.webp) |
| **Hidden**<br>![Home: Hidden](design/home-7-hidden.webp) | **No connection**<br>![Home: No connection](design/home-8-no-connection.webp) |   |

## Squad: getting together

- Up to 5 people, invited friends only. Everyone plays the same game.
- Press + to invite. Inviting someone is what starts a squad.
- The invited friend sees Decline and Join in place of Random game, and a badge on the toolbar icon.
- There is no leader. Press your own circle to leave, at any time.
- The squad ends when one person is left.

|   |   |   |
| --- | --- | --- |
| **Invite**<br>![Squad: getting together: Invite](design/squad-getting-together-1-invite.webp) | **Waiting for them**<br>![Squad: getting together: Waiting for them](design/squad-getting-together-2-waiting-for-them.webp) | **Your friend gets asked**<br>![Squad: getting together: Your friend gets asked](design/squad-getting-together-3-your-friend-gets-asked.webp) |
| **Squad**<br>![Squad: getting together: Squad](design/squad-getting-together-4-squad.webp) | **Full**<br>![Squad: getting together: Full](design/squad-getting-together-5-full.webp) | **Leave**<br>![Squad: getting together: Leave](design/squad-getting-together-6-leave.webp) |

## Squad: moving on

- Random game marks you ready. Pressing the bar again takes it back.
- The squad moves when everyone is ready, all or nothing. Nobody stays behind.
- The toolbar badge shows how many of the squad are ready.
- Closing the game fades your circle, and drops you from the squad about 3 minutes later.

|   |   |   |
| --- | --- | --- |
| **You are ready**<br>![Squad: moving on: You are ready](design/squad-moving-on-1-you-are-ready.webp) | **Popup closed**<br>![Squad: moving on: Popup closed](design/squad-moving-on-2-popup-closed.webp) | **Everyone else is ready**<br>![Squad: moving on: Everyone else is ready](design/squad-moving-on-3-everyone-else-is-ready.webp) |
| **Everyone moves**<br>![Squad: moving on: Everyone moves](design/squad-moving-on-4-everyone-moves.webp) | **gus closed the game**<br>![Squad: moving on: gus closed the game](design/squad-moving-on-5-gus-closed-the-game.webp) | **gus is out**<br>![Squad: moving on: gus is out](design/squad-moving-on-6-gus-is-out.webp) |

## Add friends

By exact username or invite link. Requests have to be accepted. Find looks up the username, then
offers Follow or Add friend.

|   |   |   |
| --- | --- | --- |
| **Add friends**<br>![Add friends: Add friends](design/add-friends-1-add-friends.webp) | **No friends yet**<br>![Add friends: No friends yet](design/add-friends-2-no-friends-yet.webp) | **Wrong name**<br>![Add friends: Wrong name](design/add-friends-3-wrong-name.webp) |
| **Request sent**<br>![Add friends: Request sent](design/add-friends-4-request-sent.webp) | **Link copied**<br>![Add friends: Link copied](design/add-friends-5-link-copied.webp) | **More**<br>![Add friends: More](design/add-friends-6-more.webp) |
| **Remove**<br>![Add friends: Remove](design/add-friends-7-remove.webp) |   |   |

## Follow

- Pressing someone's name anywhere opens their profile page in a new tab.
- The people you follow are listed under your friends on the Add friends screen.
- Your followers are listed in Settings.

|   |   |   |
| --- | --- | --- |
| **Find someone**<br>![Follow: Find someone](design/follow-1-find-someone.webp) | **Everyone you follow**<br>![Follow: Everyone you follow](design/follow-2-everyone-you-follow.webp) | **Your followers**<br>![Follow: Your followers](design/follow-3-your-followers.webp) |

## Sign up

Google, X, or email with a six-digit code. Then a username. **The Google and X screens are proposed, not
approved yet.**

Google and X open in a tab of their own, because a popup closes as soon as it loses focus. The tab ends on
a page saying it worked or didn't. Opening Jamful from there carries on, which works the same in every
browser, Safari included.

|   |   |   |
| --- | --- | --- |
| **Sign up**<br>![Sign up: Sign up](design/sign-up-1-sign-up.webp) | **Back from Google or X**<br>![Sign up: Back from Google or X](design/sign-up-2-back-from-google-or-x.webp) | **Cancelled at Google or X**<br>![Sign up: Cancelled at Google or X](design/sign-up-3-cancelled-at-google-or-x.webp) |
| **Wrong email**<br>![Sign up: Wrong email](design/sign-up-4-wrong-email.webp) | **Code**<br>![Sign up: Code](design/sign-up-5-code.webp) | **Wrong code**<br>![Sign up: Wrong code](design/sign-up-6-wrong-code.webp) |
| **Username**<br>![Sign up: Username](design/sign-up-7-username.webp) | **Taken**<br>![Sign up: Taken](design/sign-up-8-taken.webp) |   |

## Settings

The avatar opens a small menu. Profile, your own page, and Settings are inside it.

|   |   |   |
| --- | --- | --- |
| **Menu**<br>![Settings: Menu](design/settings-1-menu.webp) | **Settings**<br>![Settings: Settings](design/settings-2-settings.webp) | **Delete account**<br>![Settings: Delete account](design/settings-3-delete-account.webp) |

## Games page

A full tab, opened from the Games icon, with two tabs of its own. Both have search, sort and genre
chips. Only genres in the list appear, most common first.

- **Saved:** your saved games.
- **Friends & following:** games saved by your friends and the people you follow, most saved first,
  including ones you have saved too. Each shows who saved it. Pressing a face opens that person's
  page. The green dot is for friends who are playing it now, never for people you only follow.

|   |   |
| --- | --- |
| **Saved**<br>![Games page: Saved](design/games-page-1-saved.webp) | **Friends & following**<br>![Games page: Friends & following](design/games-page-2-friends-following.webp) |
| **Friends & following, filtered**<br>![Games page: Friends & following, filtered](design/games-page-3-filtered.webp) | **Nobody added yet**<br>![Games page: Nobody added yet](design/games-page-4-nobody-added-yet.webp) |
| **Filtered**<br>![Games page: Filtered](design/games-page-5-filtered.webp) | **Searched**<br>![Games page: Searched](design/games-page-6-searched.webp) |
| **No matches**<br>![Games page: No matches](design/games-page-7-no-matches.webp) | **No saved games**<br>![Games page: No saved games](design/games-page-8-no-saved-games.webp) |
| **More**<br>![Games page: More](design/games-page-9-more.webp) | **Feedback**<br>![Games page: Feedback](design/games-page-10-feedback.webp) |
| **Pinned**<br>![Games page: Pinned](design/games-page-11-pinned.webp) | **Removed**<br>![Games page: Removed](design/games-page-12-removed.webp) |

## Profile page

A public web page at `jamful.social/<username>`. It works without the extension.

- Saved games, with search, sort and genre chips. No tabs, because a friends tab would show
  strangers who that person's friends are.
- Friends also see what the person is playing, large at the top, with Play.
- Follow and Add friend are at the top right. A friend's page shows neither. Your own has Copy link.
- Without the extension, Add to Chrome takes their place. On a phone there is no install button.
- **The invite link is a different link.** `jamful.social/add/<code>` holds a secret code that makes
  two people friends at once and expires after 7 days. The profile address must never do that. Both
  use this page design; the invite link shows Accept.

|   |   |
| --- | --- |
| **Someone new**<br>![Profile page: Someone new](design/profile-page-1-someone-new.webp) | **Following**<br>![Profile page: Following](design/profile-page-2-following.webp) |
| **A friend, playing**<br>![Profile page: A friend, playing](design/profile-page-3-a-friend-playing.webp) | **A friend, not playing**<br>![Profile page: A friend, not playing](design/profile-page-4-a-friend-not-playing.webp) |
| **No saved games**<br>![Profile page: No saved games](design/profile-page-5-no-saved-games.webp) | **Your own**<br>![Profile page: Your own](design/profile-page-6-your-own.webp) |
| **Without Jamful**<br>![Profile page: Without Jamful](design/profile-page-7-without-jamful.webp) | **From an invite link**<br>![Profile page: From an invite link](design/profile-page-8-from-an-invite-link.webp) |
| **Wrong name**<br>![Profile page: Wrong name](design/profile-page-9-wrong-name.webp) | **On a phone**<br>![Profile page: On a phone](design/profile-page-10-on-a-phone.webp) |

## Limits to build around

- Profile pages share the site's addresses, so page names such as `add`, `privacy` and `tos` have
  to be blocked as usernames. `RESERVED_USERNAMES` does not have them yet.
- Follow, Add friend and seeing what a friend is playing need the website to talk to the extension.
  Firefox has no `externally_connectable`, so it needs another way. Safari has not been checked.
- Profile pages should ask search engines not to list them, as the invite page does.

- The extension holds a live connection only while the popup is open. Closed, it checks in about
  once a minute, so nothing can rely on an instant move with the popup closed.
- Presence currently lasts 12 minutes without a check-in (`PRESENCE_LEASE_MS`). Dropping
  someone from a squad after 3 needs more frequent check-ins.

## Not decided

- What happens when someone is away but leaves the game open. As designed, the squad waits for them
  until they leave.
- Where to unblock someone. Block is in the friend menu, but no screen lists blocked people.
