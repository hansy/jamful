import { Link, createFileRoute } from "@tanstack/react-router";

import { LegalPage, Section } from "#/components/legal-page";

export const Route = createFileRoute("/tos")({ component: TermsPage });

function TermsPage() {
  return (
    <LegalPage title="Terms of Service" updated="December 28, 2026">
        <p className="leading-7">
          These terms describe the basic rules for using Jamful, a browser extension and API for playing web
          games with friends.
        </p>

        <Section title="Using Jamful">
          <p>
            You may use Jamful to play and save web games, curate some of them, follow people, add friends, and
            play along with them in squads. All of it works without a Jamful account.
          </p>
          <p>
            You are responsible for your browser, your Jamful account, any email address you connect to it, and
            any activity performed through your Jamful session.
          </p>
        </Section>

        <Section title="Accounts">
          <p>
            You create a Jamful account, and sign back in, with Google, X, Bluesky or a code sent to your email address. You choose a
            username, which you can change.
          </p>
          <p>
            You can delete your account, or your data if you have none, at any time from the extension. See the{" "}
            <Link to="/privacy">Privacy Policy</Link> for what is removed.
          </p>
        </Section>

        <Section title="Usernames">
          <p>
            Usernames are unique. They are 3 to 18 characters of lowercase
            letters, numbers and hyphens, and start and end with a letter or number.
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

        <Section title="Friends">
          <p>
            Anyone who has your friend code can become your friend at once. Share it only with people
            you want as friends. It does not change.
          </p>
          <p>You can remove friends at any time.</p>
        </Section>

        <Section title="What is public">
          <p>
            Your profile page shows your username, avatar, follower count and the games you curate. Anyone can
            open it and follow you.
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
            harass others, including through squad invites, curated games or usernames.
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
