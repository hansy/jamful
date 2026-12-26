# Jamful design

The approved design for the extension and profile pages, as of 2026-12-26. **Only the server
side of it is built, without squads** (see "What the code still has"). Where this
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

Following people and curating games were added after this list was made and have no place in the
order yet.

## Rules

- The popup is the main navigation. Full pages are for content: your games, people's profiles, and the avatar studio.
- Each screen has one lead thing. Reach everything else through icons.
- Labels only. The interface never explains itself in sentences. After an action, a short message says
  what happened (see Messages).
- Do not add features that are not in this file without asking the owner.
- Everything must work from the popup alone, with no side panel. Safari is supported from day one.
- Presence works with the popup closed.
- Random game, saving, saved games and the avatar studio need no account. Friends, squads, following and curating do.

## Dropped, do not bring back

- Chat of any kind, and with it muting and reporting. The worry was spam.
- Anything about strangers on the same page, including a count of them.
- Tabs in the popup header. The two tabs on the Games page are fine.
- Profiles inside the popup, and any sign of what the people you follow are playing.
- The old Discover page of games to browse, and Recently played. The Discover tab is a different thing.
- Sending feedback to developers.
- Choosing for each game whether friends see you playing it. Hidden covers all of them.
- A screen, menu item or line that explains who can see what.
- The "…" menu on saved games. Star, pin and remove are on the game itself.
- The small letter characters, the hop animation and the black-and-white look. Today's avatars are
  different: they come from the avatar studio.
- "Stayed" or catching up in a squad.

## Who sees what

Following is one way and needs no approval. Anyone can follow anyone. Being friends includes
everything following gives, and two people following each other are not friends.

| | Anyone | Follower | Friend |
| --- | --- | --- | --- |
| See their saved games | No | No | No |
| Open their profile page, with their curated games | Yes | Yes | Yes |
| Their newest curated games go to your Discover tab | No | Yes | Yes |
| See what they are playing | No | No | Yes |
| Invite them to a squad | No | No | Yes |

- Saved games are private. Curated ones are the few of them a player puts on their profile with the star.
- Removing a saved game takes it off the profile too.
- Hidden, in the menu at the top right, stops friends seeing what you are playing. It does not hide your curated games.
- "Who can add me" is about friend requests only. It does not stop people following you.
- Profiles show how many followers someone has, never who they are. There is no list of your own for now. The
  server can still remove or block one.
- How long you have played a game is only ever shown to you.

Private means other players can't see them. For people with an account, Jamful's server stores saved games,
and Jamful could read them. How they are kept is in `docs/ATPROTO.md`. Before the extension uses this, the
website's privacy page, which says likes stay in the browser, has to be rewritten.

## Messages

Shown for a moment after an action, with one button at most. They are the only place the interface says who
can see something.

| After | Message | Button |
| --- | --- | --- |
| Save | Saved. Only you see it | Undo |
| Star | Curated. It's on your profile | View |
| Star again | No longer curated | Undo |
| Remove a saved game | Removed | Undo |
| Follow | Following | |
| Add friend | Request sent. Friends see each other play | |
| Accepting a request | Friends. You'll see each other play | |
| A change in the avatar studio that fails to save | Couldn't save | Try again |

## What the code still has

The extension and website are from before this design. The extension still has the small letter characters, page
chat with its mute and report features, and the list of people on the same page. Squads don't exist anywhere yet.

The avatars are built: the engine is `packages/avatar`, the extension draws them with
`apps/extension/components/mini-avatar.tsx`, and players make theirs in the avatar studio
(`apps/extension/entrypoints/avatar/`, notes in `docs/design/avatar/README.md`). An avatar is only saved in the
player's own browser. The server needs to store it too, so other people and public profiles can show it.
The studio works, but still has its first look, cream and orange. Its new look is under "Avatar studio".

The server has following, saved games, curated games, Discover, profiles, and sign-in with Google, X and
Bluesky. The extension and website don't use any of it yet.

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

- People are their avatars from the avatar studio, everywhere. There are no letter circles. In lists and other small
  places they stand still with empty hands. On profiles and in squads they hold their gear, and only the squad moves.
- A green dot on a friend's avatar means they are playing. Friends who are away are faded.
- Your own status is a dot on the menu icon at the top right, not on your avatar: green for visible, grey for
  hidden, none if you have not signed up. The icon is a plain person in a circle, because your avatar is already
  on the squad line.
- The popup is 380 × 572px. Buttons and icons have a 44px target.
- The squad walks to the right and the ground moves under it. Both stop under
  `prefers-reduced-motion`.

## Players

![Player states](design/players-1-player-states.webp)

## Home

From top to bottom:

- Header: logo and "Jamful", the Games icon, the menu icon with your status dot.
- The page you are on, with Save or Saved. Not shown on a new tab. Once it is saved, a star beside Saved
  curates it.
- Friends, playing first, with Play to open the same game. The icon beside the heading opens Add
  friends, with a count of waiting requests.
- The squad line, always shown. Alone, it is your avatar and an empty + circle. Pressing your avatar
  opens the avatar studio, in a squad or not. You have an avatar before you sign up too.
- Random game, in its own bar at the bottom.

|   |   |   |
| --- | --- | --- |
| **On a game**<br>![Home: On a game](design/home-1-on-a-game.webp) | **Saved**<br>![Home: Saved](design/home-2-saved.webp) | **Curated**<br>![Home: Curated](design/home-3-curated.webp) |
| **No longer curated**<br>![Home: No longer curated](design/home-4-no-longer-curated.webp) | **Unsaved**<br>![Home: Unsaved](design/home-5-unsaved.webp) | **New tab**<br>![Home: New tab](design/home-6-new-tab.webp) |
| **Nobody playing**<br>![Home: Nobody playing](design/home-7-nobody-playing.webp) | **No friends yet**<br>![Home: No friends yet](design/home-8-no-friends-yet.webp) | **Hidden**<br>![Home: Hidden](design/home-9-hidden.webp) |
| **No connection**<br>![Home: No connection](design/home-10-no-connection.webp) |    |    |

## Avatar studio

Opened by pressing your own avatar on the squad line, in a full tab. Pointing at it shows a pencil. There is no
other way in.

- It is the studio that already exists (`apps/extension/entrypoints/avatar/`), with the same parts, items and
  controls. Two things change: the look, to match the rest of Jamful, and saving, which happens by itself.
- Your avatar is on the left. Drag to turn it. Randomize makes a whole new one. The button at the top right of the
  picture switches between close up and full view.
- Body, Face, Outfit and Gear are the tabs. Under them are the parts of each, then the items, then the styles or
  sliders for the chosen item. The round button is its color.
- Pointing at an item or a color tries it on. Pressing keeps it and saves it. There is no Save button, and nothing
  says it was saved. Only a failed save shows a message, with Try again.
- Undo steps back through every change since the studio was opened, Randomize included, and saves the result. One
  drag of a slider is one step. It is faded when there is nothing to undo.
- Once the server stores avatars, send it the avatar when changes settle, not on every step of a slider.

|   |   |
| --- | --- |
| **Pointing at your avatar**<br>![Avatar studio: Pointing at your avatar](design/avatar-studio-1-pointing-at-your-avatar.webp) | **Back on Home**<br>![Avatar studio: Back on Home](design/avatar-studio-9-back-on-home.webp) |

|   |   |
| --- | --- |
| **Body**<br>![Avatar studio: Body](design/avatar-studio-2-body.webp) | **Face**<br>![Avatar studio: Face](design/avatar-studio-3-face.webp) |
| **Outfit**<br>![Avatar studio: Outfit](design/avatar-studio-4-outfit.webp) | **Gear**<br>![Avatar studio: Gear](design/avatar-studio-5-gear.webp) |
| **Pointing at a hat**<br>![Avatar studio: Pointing at a hat](design/avatar-studio-6-pointing-at-a-hat.webp) | **Picking a color**<br>![Avatar studio: Picking a color](design/avatar-studio-7-picking-a-color.webp) |
| **Hat and color picked**<br>![Avatar studio: Hat and color picked](design/avatar-studio-8-hat-and-color-picked.webp) | **Randomized**<br>![Avatar studio: Randomized](design/avatar-studio-10-randomized.webp) |
| **Couldn't save**<br>![Avatar studio: Couldn't save](design/avatar-studio-11-couldn-t-save.webp) | **No WebGL**<br>![Avatar studio: No WebGL](design/avatar-studio-12-no-webgl.webp) |

## Squad: getting together

- Up to 5 people, invited friends only. Everyone plays the same game.
- Press + to invite. Inviting someone is what starts a squad.
- The invited friend sees Decline and Join in place of Random game, and a badge on the toolbar icon.
- There is no leader. Leave squad is in the menu at the top right, only while you are in one. You can leave at any
  time.
- The squad ends when one person is left.

|   |   |   |
| --- | --- | --- |
| **Invite**<br>![Squad: getting together: Invite](design/squad-getting-together-1-invite.webp) | **Waiting for them**<br>![Squad: getting together: Waiting for them](design/squad-getting-together-2-waiting-for-them.webp) | **Your friend gets asked**<br>![Squad: getting together: Your friend gets asked](design/squad-getting-together-3-your-friend-gets-asked.webp) |
| **Squad**<br>![Squad: getting together: Squad](design/squad-getting-together-4-squad.webp) | **Full**<br>![Squad: getting together: Full](design/squad-getting-together-5-full.webp) | **Leave**<br>![Squad: getting together: Leave](design/squad-getting-together-6-leave.webp) |

## Squad: moving on

- Random game marks you ready. Pressing the bar again takes it back.
- The squad moves when everyone is ready, all or nothing. Nobody stays behind.
- The toolbar badge shows how many of the squad are ready.
- Closing the game fades your avatar and stops it walking, and drops you from the squad about 3 minutes later.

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
| **Request sent**<br>![Add friends: Request sent](design/add-friends-4-request-sent.webp) | **Request accepted**<br>![Add friends: Request accepted](design/add-friends-5-request-accepted.webp) | **Link copied**<br>![Add friends: Link copied](design/add-friends-6-link-copied.webp) |
| **More**<br>![Add friends: More](design/add-friends-7-more.webp) | **Remove**<br>![Add friends: Remove](design/add-friends-8-remove.webp) |    |

## Follow

- Pressing someone's name anywhere opens their profile page in a new tab.
- The people you follow are listed under your friends on the Add friends screen.

|   |   |   |
| --- | --- | --- |
| **Find someone**<br>![Follow: Find someone](design/follow-1-find-someone.webp) | **Followed**<br>![Follow: Followed](design/follow-2-followed.webp) | **Everyone you follow**<br>![Follow: Everyone you follow](design/follow-3-everyone-you-follow.webp) |

## Sign up

Google, X, Bluesky, or email with a six-digit code. Then a username.

They open in a tab of their own, because a popup closes as soon as it loses focus. The tab ends on
a page saying it worked or didn't. Opening Jamful from there carries on, which works the same in every
browser, Safari included.

Bluesky asks for the handle first, because the person's own host does the signing in. Any AT Protocol account
works, not only ones on bsky.social. The username starts out as the first part of the handle.

|   |   |   |
| --- | --- | --- |
| **Sign up**<br>![Sign up: Sign up](design/sign-up-1-sign-up.webp) | **Bluesky**<br>![Sign up: Bluesky](design/sign-up-2-bluesky.webp) | **Wrong handle**<br>![Sign up: Wrong handle](design/sign-up-3-wrong-handle.webp) |
| **Back from Google, X or Bluesky**<br>![Sign up: Back from Google, X or Bluesky](design/sign-up-4-back-from-google-x-or-bluesky.webp) | **Cancelled there**<br>![Sign up: Cancelled there](design/sign-up-5-cancelled-there.webp) | **Wrong email**<br>![Sign up: Wrong email](design/sign-up-6-wrong-email.webp) |
| **Code**<br>![Sign up: Code](design/sign-up-7-code.webp) | **Wrong code**<br>![Sign up: Wrong code](design/sign-up-8-wrong-code.webp) | **Username**<br>![Sign up: Username](design/sign-up-9-username.webp) |
| **Taken**<br>![Sign up: Taken](design/sign-up-10-taken.webp) |    |    |

## Settings

The icon at the top right opens a small menu. Visible or Hidden is chosen there, and Profile,
your own page, and Settings are inside it. In a squad it also has Leave squad.

Edit name changes your username. Your avatar is only changed in the avatar studio.

Bluesky can be connected and disconnected here. It can't be disconnected while it is the only way to sign in.

|   |   |   |
| --- | --- | --- |
| **Menu**<br>![Settings: Menu](design/settings-1-menu.webp) | **Settings**<br>![Settings: Settings](design/settings-2-settings.webp) | **Bluesky connected**<br>![Settings: Bluesky connected](design/settings-3-bluesky-connected.webp) |
| **Delete account**<br>![Settings: Delete account](design/settings-4-delete-account.webp) |    |    |

## Games page

A full tab, opened from the Games icon, with two tabs of its own. Both have search, sort and genre
chips. Only genres in the list appear, most common first.

### Saved

Your saved games. Curated ones always show their star. Pointing at a game shows its star, pin and remove.
The Curated switch leaves only curated ones.

|   |   |
| --- | --- |
| **Saved**<br>![Games page: Saved: Saved](design/games-page-saved-1-saved.webp) | **Pointing at a game**<br>![Games page: Saved: Pointing at a game](design/games-page-saved-2-pointing-at-a-game.webp) |
| **Star pressed**<br>![Games page: Saved: Star pressed](design/games-page-saved-3-star-pressed.webp) | **Curated switched on**<br>![Games page: Saved: Curated switched on](design/games-page-saved-4-curated-switched-on.webp) |
| **Nothing curated yet**<br>![Games page: Saved: Nothing curated yet](design/games-page-saved-5-nothing-curated-yet.webp) | **Filtered**<br>![Games page: Saved: Filtered](design/games-page-saved-6-filtered.webp) |
| **Searched**<br>![Games page: Saved: Searched](design/games-page-saved-7-searched.webp) | **No matches**<br>![Games page: Saved: No matches](design/games-page-saved-8-no-matches.webp) |
| **No saved games**<br>![Games page: Saved: No saved games](design/games-page-saved-9-no-saved-games.webp) | **Pinned**<br>![Games page: Saved: Pinned](design/games-page-saved-10-pinned.webp) |
| **Removed**<br>![Games page: Saved: Removed](design/games-page-saved-11-removed.webp) |    |

### Discover

20 games curated by your friends and the people you follow, each once, newest first, without any you have
saved. Saving one takes it out and lets the next in. There is no limit on how many games someone can curate.

Half come from friends and half from people you follow. Within each half people take turns: everyone's newest
goes in before anyone's second. When one half runs short, the other fills it. Someone who is both counts as a
friend.

It changes once a day, at midnight UTC. A game curated today shows up tomorrow. The server works this out when
Discover is opened, so there is no daily job to run.

Each game shows who curated it. Pressing a face opens that person's page. The green dot is for friends who
are playing it now, never for people you only follow.

|   |   |
| --- | --- |
| **Discover**<br>![Games page: Discover: Discover](design/games-page-discover-1-discover.webp) | **Filtered**<br>![Games page: Discover: Filtered](design/games-page-discover-2-filtered.webp) |
| **Nobody added yet**<br>![Games page: Discover: Nobody added yet](design/games-page-discover-3-nobody-added-yet.webp) |    |

## Profile page

A public web page at `jamful.social/<username>`. It works without the extension.

- Curated games, newest first. No tabs, because a friends tab would show strangers who that person's
  friends are.
- The number of followers is under the name, for everyone.
- Friends also see what the person is playing, large at the top, with Play.
- Follow and Add friend are at the top right. A friend's page shows neither. Your own has Copy link,
  and Pick games while nothing is curated.
- Without the extension, Add to Chrome takes their place. On a phone there is no install button.
- **The invite link is a different link.** `jamful.social/add/<code>` holds a secret code that makes
  two people friends at once and expires after 7 days. The profile address must never do that. Both
  use this page design; the invite link shows Accept.

|   |   |
| --- | --- |
| **Someone new**<br>![Profile page: Someone new](design/profile-page-1-someone-new.webp) | **Followed**<br>![Profile page: Followed](design/profile-page-2-followed.webp) |
| **A friend, playing**<br>![Profile page: A friend, playing](design/profile-page-3-a-friend-playing.webp) | **A friend, not playing**<br>![Profile page: A friend, not playing](design/profile-page-4-a-friend-not-playing.webp) |
| **Nothing curated**<br>![Profile page: Nothing curated](design/profile-page-5-nothing-curated.webp) | **Your own**<br>![Profile page: Your own](design/profile-page-6-your-own.webp) |
| **Your own, nothing curated**<br>![Profile page: Your own, nothing curated](design/profile-page-7-your-own-nothing-curated.webp) | **Without Jamful**<br>![Profile page: Without Jamful](design/profile-page-8-without-jamful.webp) |
| **From an invite link**<br>![Profile page: From an invite link](design/profile-page-9-from-an-invite-link.webp) | **Wrong name**<br>![Profile page: Wrong name](design/profile-page-10-wrong-name.webp) |
| **On a phone**<br>![Profile page: On a phone](design/profile-page-11-on-a-phone.webp) |    |

## Limits to build around

- Profile pages share the site's addresses, so page names such as `add`, `privacy` and `tos` are blocked
  as usernames. When the website gets a new page, add its name to `RESERVED_USERNAMES`.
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
