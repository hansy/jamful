import type { ReactNode } from "react"
import { Link, createFileRoute } from "@tanstack/react-router"

import { SiteFooter } from "#/components/site-footer"
import { SiteHeader } from "#/components/site-header"
import { Separator } from "#/components/ui/separator"

export const Route = createFileRoute("/privacy")({ component: PrivacyPage })

function PrivacyPage() {
  return (
    <main className="min-h-screen">
      <SiteHeader maxWidth="max-w-4xl" />

      <article className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-6 py-16">
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">Last updated December 11, 2026</p>
          <h1 className="text-4xl font-semibold tracking-tight">Privacy Policy</h1>
          <p className="text-lg leading-8 text-muted-foreground">
            Jamful is a browser extension for saving the web games you play and,
            if you choose, seeing what your friends are playing. This page
            explains what information Jamful uses, where it is kept, and how to
            remove it.
          </p>
        </div>

        <PolicySection title="What stays in your browser">
          <p>
            You can use Jamful without an account. The games you like and
            everything about them stay in browser extension storage on your
            device: each game's address, title, icon and cover image, your tags
            and pins, play counts, play time, when you last played, and your
            per-game sharing switches. Jamful never sends your likes, covers,
            tags, titles or exact play time to its servers. A summary of your
            play goes out only as the anonymous report described below.
          </p>
          <p>
            If you use friends features, the extension also keeps your Jamful
            session token and cached friends and activity data in extension
            storage. You can export your likes to a file and import them again.
            Removing the extension removes this data from your browser.
          </p>
        </PolicySection>

        <PolicySection title="Your Jamful account">
          <p>
            Jamful creates an account only when you choose to use friends
            features, by selecting Get started in the extension's Friends view
            or accepting an invite link. A new account gets a randomly generated
            username, such as{" "}
            <span className="whitespace-nowrap">swift-otter-482</span>. For
            that account, Jamful's servers store:
          </p>
          <ul className="flex list-disc flex-col gap-2 pl-5">
            <li>your username, and your setting for who can send you friend requests;</li>
            <li>your friendships, pending friend requests you sent or received, and people you block;</li>
            <li>your invite link codes and when they expire;</li>
            <li>
              if you verify an email address, a keyed hash of that address (not
              the address itself);
            </li>
            <li>
              if you link an X account, your X user id, handle and profile image
              address;
            </li>
            <li>
              while you are playing and sharing, your current presence (see
              below);
            </li>
            <li>
              basic timestamps needed to run these features, such as when a
              friend request was sent or a username was changed.
            </li>
          </ul>
        </PolicySection>

        <PolicySection title="Email addresses">
          <p>
            Verifying an email address is optional. It lets you claim a custom
            username and recover your account later. When you enter an address,
            Jamful sends a 6-digit code to it. Jamful stores only an HMAC-SHA256
            hash of the trimmed, lowercased address, made with a secret key, and
            never stores the address itself. That means Jamful cannot read your
            address back or email you about anything else. Verification codes
            are stored hashed, can be used once, and expire after 10 minutes.
          </p>
        </PolicySection>

        <PolicySection title="Linking X">
          <p>
            Linking an X account is optional. It verifies your account, lets you
            claim a custom username, and lets you sign back in. Jamful asks X
            only for read-only access to basic account details and the basic
            post information X requires for sign-in. Jamful stores your X user
            id, handle and profile image address. It does not store X access or
            refresh tokens, does not read who you follow, and cannot post, like,
            follow or send messages for you.
          </p>
        </PolicySection>

        <PolicySection title="Presence: what friends see">
          <p>
            When you play a game you have liked, Jamful can show your friends
            what you are playing, with a Play link to the game. The extension
            sends presence only when all of these are true: you have an account,
            the game is one you liked, that game's "share with friends" switch is
            on, and you are not in invisible mode.
          </p>
          <p>
            Presence contains the game page's address and title. Only the origin
            and path of the address are kept; query strings and fragments are
            dropped. Presence is updated
            while you play and is meant to show current activity, not to keep a
            gameplay history.
          </p>
          <p>
            Only mutual friends can see your presence. Your friends, and people
            you have sent a friend request to or received one from, can see your
            username, your avatar and your linked X handle if you have one.
            Anyone who opens your invite link can see your username and avatar.
            Jamful has no user directory, search or browse: people can only find
            you by your exact username or an invite link you share.
          </p>
        </PolicySection>

        <PolicySection title="Anonymous usage statistics">
          <p>
            Once a day, the extension sends one report about the previous UTC
            day to Jamful's API. It covers only games you have liked, and
            contains:
          </p>
          <ul className="flex list-disc flex-col gap-2 pl-5">
            <li>the game's page address, origin and path only, with no query string or fragment;</li>
            <li>
              a play time range for that day (under 5, 5–15, 15–30, 30–60,
              60–120 or over 120 minutes) and the number of play sessions;
            </li>
            <li>whether you liked or unliked the game that day;</li>
            <li>
              yes or no flags: whether it was your first time playing the game,
              or your first this week or this month, and whether you also
              played it the week before;
            </li>
            <li>
              yes or no flags for whether it is your first active day of the
              week or month;
            </li>
            <li>
              the size of your library and the number of games with tracking
              allowed, as ranges (0, 1–2, 3–9, 10+);
            </li>
            <li>your browser family and the extension version.</li>
          </ul>
          <p>
            The report has no account, username, install or device identifier,
            and is sent without your session token. Nothing is finer than a
            day, so it has no session start times. Covers, tags, titles, pins,
            exact play times and counts, and when you last played are not sent.
            Presence and friends are not part of it. Local and private network
            addresses are never sent.
          </p>
          <p>
            The server adds the report to per-game, per-day totals and does not
            keep the report. The totals hold no account or device identifier,
            and the IP address is not stored with them. As with other API
            requests, it is used for rate limiting and kept only as a keyed hash
            for at most two days. Games in Jamful's bundled list are counted under that
            game. Other addresses are counted under the address itself, and
            totals for an address few people play are deleted after 45 days.
          </p>
          <p>
            You can turn this off in Jamful's settings. When it is off, nothing
            is recorded for reporting or sent. It is on by default. On Firefox,
            reports are sent only after you grant Firefox's "browsing activity"
            data consent, which Jamful asks for when you first use a friends
            feature.
          </p>
        </PolicySection>

        <PolicySection title="Browser permissions">
          <p>Jamful asks for as little browser access as it can:</p>
          <ul className="flex list-disc flex-col gap-2 pl-5">
            <li>
              <strong className="font-medium text-foreground">activeTab</strong>{" "}
              lets Jamful see the tab you are on only when you open Jamful from
              the toolbar, so you can like that page.
            </li>
            <li>
              <strong className="font-medium text-foreground">Per-site access</strong>{" "}
              is optional and requested one site at a time, only for games you
              like. It lets Jamful notice when you are playing that game, so it
              can count play time, send the anonymous usage report and, if you
              share, update your presence. If you decline, the like is still saved. Jamful releases
              the access when you unlike the last game on that site.
            </li>
            <li>
              <strong className="font-medium text-foreground">storage</strong>{" "}
              keeps your likes, settings and session in your browser.
            </li>
            <li>
              <strong className="font-medium text-foreground">alarms</strong>{" "}
              schedules periodic background work, such as updating your presence
              and refreshing your friends' activity.
            </li>
            <li>
              <strong className="font-medium text-foreground">identity</strong>{" "}
              opens the X sign-in window when you choose to link X.
            </li>
          </ul>
          <p>
            The extension can also reach Jamful's own API server. Jamful does not
            ask for access to all websites, your tabs, your browsing history or
            your bookmarks, and it does not see sites you have not liked.
          </p>
        </PolicySection>

        <PolicySection title="How we use information">
          <p>
            We use this information to create and recover your account, verify
            your email or X account, manage usernames, friends, requests, blocks
            and invite links, and show your presence to your friends. To limit
            abuse, Jamful's API uses your IP address, and for email codes the
            email hash, to apply rate limits. We use the anonymous usage statistics to see which
            games are popular and trending, how long people play and whether
            they come back, to rank the Discover list and, later, to give game
            developers basic numbers.
          </p>
        </PolicySection>

        <PolicySection title="Sharing">
          <p>
            Jamful does not sell your personal information. Jamful runs on
            Cloudflare infrastructure for the API, database, usage statistics,
            presence coordination and sending verification emails. Jamful uses
            no third-party analytics service. If you link X, Jamful
            relies on X for that sign-in.
          </p>
        </PolicySection>

        <PolicySection title="Usernames">
          <p>
            When you change a custom username, your old one is held for 30 days
            and only you can take it back during that time. Some names are
            reserved, and Jamful may reclaim usernames from inactive accounts at
            its discretion. The{" "}
            <Link className="underline underline-offset-4" to="/tos">
              Terms of Service
            </Link>{" "}
            describe the full username rules.
          </p>
        </PolicySection>

        <PolicySection title="Deleting your data">
          <p>
            You can delete your Jamful account from the extension's account
            settings. This deletes the account and everything attached to it on
            Jamful's servers, including your username, friendships, friend
            requests, blocks, invite links, presence, email hash and X link.
            Your likes stay in your browser until you remove them or the
            extension.
          </p>
          <p>
            Otherwise, account records are kept while your account exists.
            Invite links stop working after 7 days or when you reset them.
          </p>
        </PolicySection>

        <PolicySection title="If you used an earlier version">
          <p>
            Earlier versions of Jamful required X sign-in and stored X tokens to
            read who you follow. Accounts from those versions were carried over:
            your username was set from your X handle where possible, and Jamful
            follows became friendships or pending friend requests. Jamful no
            longer stores X tokens or reads follow lists.
          </p>
        </PolicySection>

        <PolicySection title="Contact">
          <p>
            Questions or requests can be sent to{" "}
            <a className="underline underline-offset-4" href="mailto:feedback@jamful.social">
              feedback@jamful.social
            </a>
            .
          </p>
        </PolicySection>
      </article>

      <SiteFooter maxWidth="max-w-4xl" />
    </main>
  )
}

function PolicySection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <section className="flex flex-col gap-4">
      <Separator />
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="flex flex-col gap-4 leading-7 text-muted-foreground">{children}</div>
    </section>
  )
}
