# Store listings

The name, summary, description and links are in `listing.json`, for every store. What differs is here.

## Firefox

`bun run zip:extension:firefox` writes two files to `apps/extension/.output`. At
https://addons.mozilla.org/developers/ pick "On this site", then:

| Asked for | Answer |
|---|---|
| The add-on | `jamful-extension-<version>-firefox.zip` |
| Source code | Yes: `jamful-extension-<version>-firefox-sources.zip`. Its README has the steps. |
| Works on | Firefox. Not Android, which is untested. |
| Categories | Games & Entertainment; Social & Communication |
| License | All Rights Reserved (the repo has no license) |
| Privacy policy | The text of https://jamful.social/privacy |
| Notes for reviewers | See below |

> Jamful works without an account: press Start playing, then Random game. Friends and profiles can be tried with an
> email address of your own, which gets a sign-in code. Firefox's data consent is asked for when something first needs it.
> The source code archive has a README with the build steps. It needs Bun, which is open source.

## Safari

`bun run archive:extension:safari` writes `apps/extension/.output/Jamful.xcarchive`, a Mac app around the extension
(`apps/extension/safari`, macOS 14 or later). Then:

1. In App Store Connect, add a macOS app with the bundle ID `social.jamful.app`. It can't be changed after that.
2. Open the archive. Xcode's Organizer shows it: Distribute App, then App Store Connect.
3. Fill in the listing. Category: Social Networking. Screenshots: 1280×800, without transparency.

App Privacy, from the privacy page: email address, user ID, gameplay content (saved games, friends) and browsing history
(the games saved or played) are linked to the person. Usage data is not. None is used for tracking.

Before the first submission, these rules of Apple's review need an answer:

- 4.8: an app with Google or X sign-in also has to offer one that can hide the email address, such as Sign in with Apple.
- 1.2: where people can see what others publish, they need a way to report it and to block someone.
- 2.1: reviewers need an account they can get into. Ours come with a code sent by email.
