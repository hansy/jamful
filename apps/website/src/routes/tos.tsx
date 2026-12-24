import { Link, createFileRoute } from "@tanstack/react-router";

import { LegalPage, Section } from "#/components/legal-page";

export const Route = createFileRoute("/tos")({ component: TermsPage });

function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="December 23, 2026">
        <p className="leading-7">
          These terms describe the basic rules for using Jamful, a browser extension and API for playing web
          games and seeing who else is on them.
        </p>

        <Section title="Using Jamful">
          <p>
            You may use Jamful to like web games, see who else is on them, chat, add friends, and share the liked
            games you are playing with those friends. Liking games works without an account.
          </p>
          <p>
            You are responsible for your browser, your Jamful account, any email address you connect to it, and
            any activity performed through your Jamful session.
          </p>
        </Section>

        <Section title="Accounts">
          <p>
            You sign up, and sign back in, with a code sent to your email address. A new account has a
            randomly generated username, which you can change.
          </p>
          <p>
            You can delete your account at any time from the extension. See the{" "}
            <Link to="/privacy">Privacy Policy</Link> for what is removed.
          </p>
        </Section>

        <Section title="Usernames">
          <p>
            Usernames are unique. Custom usernames are 3 to 20 characters of
            lowercase letters, numbers and underscores, and require a confirmed
            email address.
          </p>
          <p>
            Some names are reserved and cannot be claimed, including names like
            jamful, admin, support, official, moderator, staff, help and system,
            and close variants of them.
          </p>
          <p>
            You can change your username once every 30 days. After you change a
            custom username, the old one is held for 30 days, and only you can take it
            back during that time. Jamful may reclaim usernames from inactive
            accounts at its discretion.
          </p>
        </Section>

        <Section title="Friends and invites">
          <p>
            Anyone who knows your exact username can send you a friend request, unless you limit requests to
            invite links only. Requests become friendships only when you accept them.
          </p>
          <p>
            Your invite link works differently: anyone who opens it while it is valid can become your friend
            without a request step. Share it only with people you want as friends. Links expire after 7 days, and
            you can reset yours at any time to stop the old one working.
          </p>
          <p>You can remove friends and mute or report people at any time.</p>
        </Section>

        <Section title="Chat">
          <p>
            Chat messages are public to anyone on the same game. Links are not allowed. You can report a message
            that breaks these terms.
          </p>
        </Section>

        <Section title="Games and third-party services">
          <p>
            Jamful works with web games on any site. Jamful does not make, host
            or control those games. They open on their own websites.
          </p>
          <p>
            Games, GitHub, browser stores, and other third-party services are
            not controlled by Jamful. Their own terms and policies apply.
          </p>
        </Section>

        <Section title="Acceptable use">
          <p>
            Do not misuse Jamful, interfere with the service, attempt to access
            another user's account, scrape or overload the API, or use Jamful to
            harass others, including through chat, friend requests or usernames.
          </p>
        </Section>

        <Section title="Service availability">
          <p>
            Jamful is provided as-is and may change, break, or become
            unavailable. We may update, limit, or discontinue parts of the
            service as the product develops.
          </p>
        </Section>

        <Section title="Contact">
          <p>
            <a href="mailto:feedback@jamful.social">feedback@jamful.social</a>
          </p>
        </Section>
    </LegalPage>
  );
}
