# Jamful design

The approved design for the extension and profile pages, as of 2026-12-29. Where this
file disagrees with the code or `docs/API.md` about what Jamful shows or does, this file wins. The privacy rules in `API.md` still apply,
except where "Who sees what" below changes them.

The pictures in `docs/design/` are of the built app with made-up players (`seed:local`), most taken on
2026-12-27. When a screen changes, update its picture and this file together. New screens are drawn first on the
[Jamful flows canvas](https://claude.ai/artifact/JzpFuAxcu6KZqRLarAKgNx), which only the project owner can open.
Parts of the canvas are older than this file.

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

- The popup is the main navigation. Full pages are for content: your games, your people, profiles, and the avatar studio.
- Each screen has one lead thing. Reach everything else through icons.
- Labels first. After an action, a short message says what happened (see Messages). A few places carry a
  sentence, chosen by the owner on 2026-12-26: the hover notes on Visible, Hidden and +, the ? notes on Add friends (2026-12-27), the Invite friend to squad sheet, the empty
  pages of Saved and People, and the welcome screen (2026-12-31). Add no others unasked.
- Do not add features that are not in this file without asking the owner.
- Everything must work from the popup alone, with no side panel. Safari is supported from day one.
- Presence works with the popup closed.
- The toolbar icon is amber on a tab where friends can see you playing: a curated game, while Visible.
  Pointing at it says "Playing <game>". On every other tab it is grey with a dark brown
  center: Safari paints an icon with no color in it blue (the Mac's accent color). Three pictures here show the
  browser's toolbar with the icon always amber: Popup closed, and the two pages a sign-in ends on.
- No list loads everything at once. Friends, following and a profile's games come from the server a page at a time:
  as you scroll. Your own saved games are kept in the browser, so that search and
  filters work on all of them, and only the ones near the screen are drawn.
- Random game and squads show only games Jamful itself approved, from a list on the server that keeps growing.
  Players never decide what is on it. What they play, save and curate may point the owner to candidates, and no more.
  The extension carries no list of games.
- Nothing needs signing up (owner, 2026-12-28). Nothing is made on install either. The first time someone opens Add
  friends, curates a game or follows someone, they quietly get an anonymous account with a made-up username, such as
  `jolly-otter-482`. They are never told or asked, and can do everything with it.
- An anonymous account with nothing in it is deleted after 30 days without use, and any other after two years (owner,
  2026-12-29). Someone who comes back later quietly gets a new one.
- A Jamful account is for keeping it all: on a new computer, in every browser, and with a username of your own.

## Dropped, do not bring back

- Chat of any kind, and with it muting and reporting. The worry was spam.
- Anything about strangers on the same page, including a count of them.
- Tabs in the popup header. The tabs on the Games and People pages are fine.
- Profiles inside the popup, and any sign of what the people you follow are playing.
- The old Discover page of games to browse, and Recently played. The Discover tab is a different thing.
- Sending feedback to developers, and anything a developer would have to build in.
- Choosing for each game whether friends see you playing it. Curating a game shows it, and Hidden covers all of them.
- A screen or menu item that explains who can see what. The notes listed under Rules are enough.
- The "…" menu on saved games. Star, pin and remove are on the game itself.
- The small letter characters, the hop animation and the black-and-white look. Today's avatars are
  different: they come from the avatar studio.
- "Stayed" or catching up in a squad.
- Friend requests, the setting for who can send them, and the count of waiting ones. Codes replaced them.
- Blocking people.
- Friend links, and the web page they opened. There are only codes.
- A big Add friend box on Home.
- Lists of friends or of people you follow on the Add friends screen.
- The people you follow on Home, and ? notes there.

## Who sees what

Following is one way and needs no approval. Anyone can follow anyone. Being friends includes
everything following gives, and two people following each other are not friends.

| | Anyone | Follower | Friend |
| --- | --- | --- | --- |
| See their saved games | No | No | No |
| Open their profile page, with their curated games | Yes | Yes | Yes |
| Their newest curated games go to your Discover tab | No | Yes | Yes |
| See them playing one of their curated games | No | No | Yes |
| Invite them to a squad | No | No | Yes |

- Saved games are private. Curated ones are the few of them a player puts on their profile with the star.
- Removing a saved game takes it off the profile too.
- Friends see you playing only games you have curated. Playing a saved or a random game shows nothing.
- Friends see it when you opened the game from Jamful, or clicked Jamful while on it. Going to a site yourself
  and never clicking Jamful shows nothing, because Jamful asks for no access to sites.
- Hidden, in the menu at the top right, stops friends seeing you play those too, in
  every browser you are signed in on. It does not hide your curated games.
- Profiles show how many followers someone has, never who they are. There is no list of your own for now.
- How long you have played a game is only ever shown to you.

Private means other players can't see them. Saved games stay in the browser until someone creates a Jamful account.
Before that the server only has the curated ones. After it, the server stores them all, and Jamful could read them. How they are kept is in `docs/ATPROTO.md`, and the website's privacy page says so.

## Messages

A message says whether the action worked, in as few words as are clear. It never explains how Jamful works or
who can see what (owner, 2026-12-26). It is a sentence with a full stop, with one button
at most. The website and the extension use the same words.

In the popup every message shows at the top, over the header (owner, 2026-12-29), also while the Invite friend to
squad sheet is open. At the bottom it would cover Random game. The Back button stays clear. On full pages messages
are at the bottom. Each has a × to close it.

- **After an action** it always shows, and goes after 5 seconds. One about a failure also goes as soon as
  something else is tried or the screen is left.
- **When friends can't load** it shows only if there are none to show, and stays until it is closed or they load.
  Closed, it stays away for as long as the problem lasts, also when the popup is opened again.
- **About something typed**, such as a wrong code or a taken username, it is a line under that field instead.

| After | Message | Button |
| --- | --- | --- |
| Save | Saved to private list. | Undo |
| Star | Curated to your public page. | View |
| Star again | Removed from your public page. | Undo |
| Remove a saved game | Removed from private list. | Undo |
| Follow, unfollow | Following gus. / Unfollowed gus. | |
| Becoming friends | Added gus as a friend. | |
| Remove a friend | Removed gus as a friend. | |
| Save in the avatar studio | Avatar saved. | |
| Friends can't load | Couldn't load friends. | Try again |
| An action that fails | Couldn't save. / Couldn't remove. / Couldn't invite. | Try again |

Questions before removing or deleting are the question alone, such as "Remove gus as a friend?". Errors
say what failed. A button does it again where that may help. The list is in
`apps/extension/lib/user-facing-errors.ts`.

## In the code

The extension is `apps/extension` (popup, Games and People page, and avatar studio), public profiles are
`apps/website`, and the server is `apps/worker`. Squads are in `packages/shared/src/squad.ts`. Avatars are
drawn by `packages/avatar` (notes in its README) and stored on the server, so other people
and profile pages can show them.

The homepage runs the real popup in a pretend browser window. How it works and what is decided is in
`apps/website/README.md`.

Pushing `main` deploys the server and website to production.

## Look

Dark, with one amber accent. Inter for text, Space Grotesk for the name and page titles. The full
token list is `apps/extension/assets/tailwind.css`. The main ones:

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
| Corners | cards 18px, game tiles 14px, menus 16px, buttons fully round, the big button 15px |

- The big button (Random game, and Decline, Join and Ready in its place) is a raised key with a darker edge under
  it, lettered in Nunito Black. It goes down when pressed, and Ready stays down.
- People are their avatars from the avatar studio, everywhere. There are no letter circles. In lists and other small
  places they stand still with empty hands. On profiles and in squads they hold their gear, and only the squad moves.
- A green dot on a friend's avatar means they are playing. Friends who are away are faded.
- Your own status is a dot on the menu icon at the top right, not on your avatar: green for visible, grey for
  hidden, none before you have friends, follow someone or curate. The icon is a plain person in a circle, because your avatar is already
  on the squad line.
- The popup is 380 × 572px. Buttons and icons have a 44px target.
- The squad walks to the right and the ground moves under it. Both stop under
  `prefers-reduced-motion`.

## Players

![Player states](design/players-1-player-states.webp)

## Welcome

The first time the popup opens, this takes the place of everything in it, until Start playing is pressed. It does not
open by itself on install. Closing the popup without pressing anything changes nothing, and it is there again the next time.

The box is for usage stats: ticked already for most people, and unticked in Europe, where that would not count as
a yes (owner, 2026-12-31). Nothing is collected before the button is pressed, or after leaving the box unticked. The same choice is later in
Settings, as Share usage stats. What is collected is in `docs/API.md` 3.8.

|   |   |   |
| --- | --- | --- |
| **Most people**<br>![Welcome: Most people](design/welcome-1-most-people.webp) | **In Europe**<br>![Welcome: In Europe](design/welcome-2-in-europe.webp) |    |

## Home

From top to bottom:

- Header: logo and "Jamful", the Games icon, the menu icon with your status dot.
- The page you are on, with Save or Saved. Not shown on a new tab. Once it is saved, a star beside Saved
  curates it. Neither asks for anything, so there is no sheet before saving: Jamful never requests access to
  a site.
- Friends, playing first, with Play to open the same game. See Friends below.
- The squad line, always shown. Alone, it is your avatar and an empty + circle. Pressing your avatar
  opens the avatar studio, in a squad or not. You have an avatar before you sign up too.
- Random game, in its own bar at the bottom.

|   |   |   |
| --- | --- | --- |
| **On a game**<br>![Home: On a game](design/home-1-on-a-game.webp) | **Saved**<br>![Home: Saved](design/home-2-saved.webp) | **Curated**<br>![Home: Curated](design/home-3-curated.webp) |
| **No longer curated**<br>![Home: No longer curated](design/home-4-no-longer-curated.webp) | **Unsaved**<br>![Home: Unsaved](design/home-5-unsaved.webp) | **New tab**<br>![Home: New tab](design/home-6-new-tab.webp) |
| **Nobody playing**<br>![Home: Nobody playing](design/home-7-nobody-playing.webp) | **Hidden**<br>![Home: Hidden](design/home-9-hidden.webp) | **No connection**<br>![Home: No connection](design/home-10-no-connection.webp) |

### Friends

- The icon at the right of the heading opens Add friends. It is the same with nobody there: no text
  and no big button below it (owner, 2026-12-27).
- Pressing a name opens their profile page in a new tab. Pressing an avatar opens a small menu with Remove, which asks
  first.
- The people you follow are not on Home, and no heading has a ? note (owner, 2026-12-27).

|   |   |   |
| --- | --- | --- |
| **Nobody yet**<br>![Friends: Nobody yet](design/friends-1-nobody-yet.webp) | **Friends**<br>![Friends: Friends](design/friends-2-friends.webp) | **Menu on a friend**<br>![Friends: Menu on a friend](design/friends-3-menu-on-a-friend.webp) |
| **Remove**<br>![Friends: Remove](design/friends-4-remove.webp) |     |     |

## Avatar studio

Opened by pressing your own avatar on the squad line, in a full tab. Pointing at it shows a pencil. There is no
other way in.

- It is the studio that already exists (`apps/extension/entrypoints/avatar/`), with the same parts, items and
  controls. Only the look changes, to match the rest of Jamful.
- Your avatar is on the left. Drag to turn it. Randomize makes a whole new one. The button at the top right of the
  picture switches between close up and full view.
- Body, Face, Outfit and Gear are the tabs. Under them are the parts of each, then the items, then the styles or
  sliders for the chosen item. The round button is its color.
- Pointing at an item or a color tries it on. Pressing picks it.
- Nothing changes outside the studio until Save, at the top right (owner, 2026-12-27: saving by itself and Undo are
  gone). Save is amber when there is something to save, and faded when not.
- Closing the tab, reloading or going elsewhere with unsaved changes asks first. That is the browser's own question,
  as nothing else can hold a tab open, so its words and look are the browser's.

|   |   |
| --- | --- |
| **Pointing at your avatar**<br>![Avatar studio: Pointing at your avatar](design/avatar-studio-1-pointing-at-your-avatar.webp) | **Back on Home**<br>![Avatar studio: Back on Home](design/avatar-studio-9-back-on-home.webp) |

|   |   |
| --- | --- |
| **Body**<br>![Avatar studio: Body](design/avatar-studio-2-body.webp) | **Face**<br>![Avatar studio: Face](design/avatar-studio-3-face.webp) |
| **Outfit**<br>![Avatar studio: Outfit](design/avatar-studio-4-outfit.webp) | **Gear**<br>![Avatar studio: Gear](design/avatar-studio-5-gear.webp) |
| **Pointing at a hat**<br>![Avatar studio: Pointing at a hat](design/avatar-studio-6-pointing-at-a-hat.webp) | **Picking a color**<br>![Avatar studio: Picking a color](design/avatar-studio-7-picking-a-color.webp) |
| **Hat and color picked**<br>![Avatar studio: Hat and color picked](design/avatar-studio-8-hat-and-color-picked.webp) | **Randomized**<br>![Avatar studio: Randomized](design/avatar-studio-10-randomized.webp) |
| **Saved**<br>![Avatar studio: Saved](design/avatar-studio-13-saved.webp) | **Leaving without saving**<br>![Avatar studio: Leaving without saving](design/avatar-studio-14-leaving-without-saving.webp) |
| **Couldn't save**<br>![Avatar studio: Couldn't save](design/avatar-studio-11-couldn-t-save.webp) | **No WebGL**<br>![Avatar studio: No WebGL](design/avatar-studio-12-no-webgl.webp) |

## Squad: getting together

- Up to 5 people, invited friends only. Everyone plays the same game.
- A squad starts on the game you are on when it is one Jamful approved. From any other page it starts without a
  game, and gets its first when everyone is ready.
- Press + to invite. Inviting someone is what starts a squad. The sheet is titled Invite friend to squad and says:
  "Explore games together with your squad. Everyone in the squad will navigate to the same random game."
- + always opens the sheet. With nobody to invite it has an Add friend button in place of the list. The X at its top right closes it and stays there while the list scrolls.
- The invited friend sees Decline and Join in place of Random game, and a badge on the toolbar icon.
- There is no leader. Leave squad is in the menu at the top right, only while you are in one. You can leave at any
  time.
- The squad ends when one person is left.

|   |   |   |
| --- | --- | --- |
| **Invite**<br>![Squad: getting together: Invite](design/squad-getting-together-1-invite.webp) | **Waiting for them**<br>![Squad: getting together: Waiting for them](design/squad-getting-together-2-waiting-for-them.webp) | **Your friend gets asked**<br>![Squad: getting together: Your friend gets asked](design/squad-getting-together-3-your-friend-gets-asked.webp) |
| **Squad**<br>![Squad: getting together: Squad](design/squad-getting-together-4-squad.webp) | **Full**<br>![Squad: getting together: Full](design/squad-getting-together-5-full.webp) | **Leave**<br>![Squad: getting together: Leave](design/squad-getting-together-6-leave.webp) |
| **+ without friends**<br>![Squad: getting together: + without friends](design/squad-getting-together-7-no-friends.webp) |     |     |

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

People become friends with a code. There are no friend requests, so there is nothing to wait for or answer.

- Everyone has one code of eight letters and numbers. It is made the first time they look at it and never changes.
  Sharing it is saying yes, so typing someone's code makes the two friends at once, for both.
- A code never has 0, O, 1, I or L in it. It works in any case, with spaces or dashes. Copy code copies it.
- There are no friend links (owner, 2026-12-27): adding someone needs Jamful at both ends anyway, and a code does that.
- 30 tries an hour for each person and 60 for each internet connection, so codes can't be guessed. They went from
  six to eight characters on 2026-12-29, because anonymous accounts are free to make.
- Someone you removed can add you again with your code. The owner chose the plain fixed code on 2026-12-26: no
  button for a new one and no expiry, until it proves a problem.
- Follow someone looks up an exact username and offers Follow only.
- A ? beside Friend's code and one beside Follow someone say what each gives (owner, 2026-12-27: here instead of on
  Home). They are titled "Friends" and "Followings". Both have the same three lines, each with a check or a cross: "Can see each other's gameplay status", "Can
  create squads together", "Their curated games show up on your Discover page". Friends get three checks. Following
  gets only the last one.
- No lists here. Friends are on Home, and everyone is on the People page.

|   |   |   |
| --- | --- | --- |
| **Add friends**<br>![Add friends: Add friends](design/add-friends-1-add-friends.webp) | **Code copied**<br>![Add friends: Code copied](design/add-friends-2-code-copied.webp) | **Friend added**<br>![Add friends: Friend added](design/add-friends-3-friend-added.webp) |
| **Wrong code**<br>![Add friends: Wrong code](design/add-friends-4-wrong-code.webp) | **Too many tries**<br>![Add friends: Too many tries](design/add-friends-5-too-many-tries.webp) | **Found someone to follow**<br>![Add friends: Found someone to follow](design/add-friends-6-found-someone-to-follow.webp) |
| **Following them**<br>![Add friends: Following them](design/add-friends-7-following-them.webp) | **Wrong username**<br>![Add friends: Wrong username](design/add-friends-8-wrong-username.webp) | **Pointing at ? by Friend's code**<br>![Add friends: Pointing at ? by Friend's code](design/add-friends-9-about-friends.webp) |
| **Pointing at ? by Follow someone**<br>![Add friends: Pointing at ? by Follow someone](design/add-friends-10-about-following.webp) |     |     |

## Create Jamful account

In the menu, in amber, for as long as someone has none. The page says what an account is for, then offers Google, X,
Bluesky, or email with a six-digit code. It is also where you sign in.

- Creating one keeps everything: friends, squad, follows, curated games. The saved games are now stored with it too.
- Signing in to one you already have adds the games, friends and follows from this browser to it. Its own username,
  avatar and stars stay. If either was Hidden, it is Hidden. The friend code from this browser keeps working unless
  the account has its own.
- "Account created." shows on Home, after the Username screen if that came up. Signing in says nothing.

From X or Bluesky you keep the username you have there and land on Home. The Username screen only comes up when that
name is taken or doesn't fit, with it filled in. Google and email have no username, so there it always comes up.

They open in a tab of their own, because a popup closes as soon as it loses focus. The tab ends on
a page saying it worked or didn't. Opening Jamful from there carries on, which works the same in every
browser, Safari included.

Bluesky goes straight to Bluesky's own page, like Google. The few whose account is hosted elsewhere use the small
link under it, Use another AT Protocol account. That asks for the handle, which says where they sign in.

Usernames are 3 to 18 letters, numbers or hyphens, with no hyphen at either end. Those are the rules for AT
Protocol handles, so a username and its handle match. Names that are taken, reserved or on hold all say "Username taken."
X names can have underscores. Each becomes a hyphen, so `cool_guy` is `cool-guy` here, and ones at either end are dropped. A Bluesky handle counts up to its
first dot.

|   |   |   |
| --- | --- | --- |
| **Create Jamful account**<br>![Sign up: Create Jamful account](design/sign-up-1-sign-up.webp) | **Another AT Protocol account**<br>![Sign up: Another AT Protocol account](design/sign-up-2-another-account.webp) | **Wrong handle**<br>![Sign up: Wrong handle](design/sign-up-3-wrong-handle.webp) |
| **Back from Google, X or Bluesky**<br>![Sign up: Back from Google, X or Bluesky](design/sign-up-4-back-from-google-x-or-bluesky.webp) | **Cancelled there**<br>![Sign up: Cancelled there](design/sign-up-5-cancelled-there.webp) | **Wrong email**<br>![Sign up: Wrong email](design/sign-up-6-wrong-email.webp) |
| **Code**<br>![Sign up: Code](design/sign-up-7-code.webp) | **Wrong code**<br>![Sign up: Wrong code](design/sign-up-8-wrong-code.webp) | **Username**<br>![Sign up: Username](design/sign-up-9-username.webp) |
| **Taken**<br>![Sign up: Taken](design/sign-up-10-taken.webp) |    |    |

## Settings

The icon at the top right opens a small menu. Visible or Hidden is chosen there, and Profile,
your own page, and Settings are inside it. In a squad it also has Leave squad. Sign out is at the bottom.

Without a Jamful account, Create Jamful account is there instead of Sign out, which would lose everything. Visible,
Hidden and Profile only appear once there is an anonymous account. Settings then has no Edit name and no
Bluesky, and says Delete my data.

Share usage stats turns off, or on, what was chosen on the welcome screen.

Edit name changes your username. Your avatar is only changed in the avatar studio.

Bluesky can be connected and disconnected here, with the same small link for accounts hosted elsewhere. It can't be disconnected while it is the only way to sign in, or connected when another Jamful account uses it.

|   |   |   |
| --- | --- | --- |
| **Menu**<br>![Settings: Menu](design/settings-1-menu.webp) | **Settings**<br>![Settings: Settings](design/settings-2-settings.webp) | **Bluesky connected**<br>![Settings: Bluesky connected](design/settings-3-bluesky-connected.webp) |
| **Delete account**<br>![Settings: Delete account](design/settings-4-delete-account.webp) | **Menu without a Jamful account**<br>![Settings: Menu without a Jamful account](design/settings-5-menu-without-account.webp) | **Settings without a Jamful account**<br>![Settings: Settings without a Jamful account](design/settings-6-settings-without-account.webp) |

## Games page

A full tab, opened from the Games icon, with two tabs of its own. Games and People at the top right lead to the
People page. Both have search, sort and genre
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

## People page

The same full tab as the Games page. Games and People at its top right switch between them, and each goes back to
the tab it was last on. People has two tabs of its own, Friends and Following, by username, with search.

- This is where you unfollow someone and look through all your friends. Home lists friends only.
- Search looks for part of a username, on the tab you are on. It finds people you already have, never strangers.
  The server looks when the list is too long to have here.
- Remove asks first. Unfollow doesn't, since following again needs no one else.
- The green dot is for friends playing now. Following never shows it.
- A name or avatar opens that person's profile page.
- Without anyone, a description says what friends or following are for, and a button opens Add friends.

### Friends

|   |   |
| --- | --- |
| **Friends**<br>![People page: Friends: Friends](design/people-page-friends-1-friends.webp) | **Searched**<br>![People page: Friends: Searched](design/people-page-friends-2-searched.webp) |
| **Remove pressed**<br>![People page: Friends: Remove pressed](design/people-page-friends-3-remove.webp) | **Removed**<br>![People page: Friends: Removed](design/people-page-friends-4-removed.webp) |
| **No friends**<br>![People page: Friends: No friends](design/people-page-friends-5-no-friends.webp) |    |

### Following

|   |   |
| --- | --- |
| **Following**<br>![People page: Following: Following](design/people-page-following-1-following.webp) | **Unfollowed**<br>![People page: Following: Unfollowed](design/people-page-following-2-unfollowed.webp) |
| **Not following anyone**<br>![People page: Following: Not following anyone](design/people-page-following-3-not-following-anyone.webp) | **No matches**<br>![People page: Following: No matches](design/people-page-following-4-no-matches.webp) |

## Profile page

A public web page at `jamful.social/u/<username>`. It works without the extension.

- Curated games, newest first. No tabs, because a friends tab would show strangers who that person's
  friends are.
- The number of followers is under the name, for everyone.
- Friends also see what the person is playing, large at the top, with Play.
- Follow is at the top right, the only button on someone else's page. A friend's page doesn't show it, and there is no "…" menu. Your own has Copy link,
  and Pick games while nothing is curated.
- Without the extension, Add to Chrome takes their place. On a phone there is no install button.
- Your own Copy link is the address of this page. It never makes anyone a friend.

|   |   |
| --- | --- |
| **Someone new**<br>![Profile page: Someone new](design/profile-page-1-someone-new.webp) | **Followed**<br>![Profile page: Followed](design/profile-page-2-followed.webp) |
| **A friend, playing**<br>![Profile page: A friend, playing](design/profile-page-3-a-friend-playing.webp) | **A friend, not playing**<br>![Profile page: A friend, not playing](design/profile-page-4-a-friend-not-playing.webp) |
| **Nothing curated**<br>![Profile page: Nothing curated](design/profile-page-5-nothing-curated.webp) | **Your own**<br>![Profile page: Your own](design/profile-page-6-your-own.webp) |
| **Your own, nothing curated**<br>![Profile page: Your own, nothing curated](design/profile-page-7-your-own-nothing-curated.webp) | **Without Jamful**<br>![Profile page: Without Jamful](design/profile-page-8-without-jamful.webp) |
| **Wrong name**<br>![Profile page: Wrong name](design/profile-page-10-wrong-name.webp) | **On a phone**<br>![Profile page: On a phone](design/profile-page-11-on-a-phone.webp) |

## Limits to build around

- Follow and seeing what a friend is playing need the website to talk to the extension.
  Firefox has no `externally_connectable`, so it needs another way. The website looks for the Chrome
  extension's id, so in Safari it does not find Jamful either.
- Profile pages ask search engines not to list them.
- Nothing holds a live connection. The popup asks about the squad every two seconds; closed, the extension
  checks about every half minute, so nothing can rely on an instant move with the popup closed.
- Presence lasts 12 minutes without a check-in (`PRESENCE_LEASE_MS`). Squads check in far more often, to
  drop someone after 3 (`packages/shared/src/squad.ts`).

## Not decided

- What happens when someone is away but leaves the game open. As designed, the squad waits for them
  until they leave.
