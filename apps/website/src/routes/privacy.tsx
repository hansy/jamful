import { Link, createFileRoute } from "@tanstack/react-router";
import { PRODUCT_METADATA } from "@jamful/shared";

import { LegalPage, Section } from "#/components/legal-page";

export const Route = createFileRoute("/privacy")({ component: PrivacyPage });

function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="December 29, 2026">
      <p className="leading-7">
        Jamful is a browser extension for playing web games, saving the ones you like, and playing along with
        friends.
      </p>

      <Section title="Before you use friends, following or curating">
        <p>
          Your saved games, avatar, play time and settings stay in your browser. Removing the extension removes
          them. About your play, Jamful sends only the anonymous usage report below. For Random game it
          asks Jamful's server for a batch of games, without saying who is asking. It also loads the pictures of
          games Jamful knows from jamful.social when it shows them.
        </p>
      </Section>

      <Section title="Without a Jamful account">
        <p>
          The first time you open Add friends, curate a game or follow someone, Jamful's server gives your browser
          a made-up username, with no name or email address. It then stores:
        </p>
        <ul>
          <li>that username and your avatar;</li>
          <li>the games you curated;</li>
          <li>your friends, your friend code and the people you follow.</li>
        </ul>
        <p>The rest of your saved games stay in your browser.</p>
        <p>
          All of this is deleted after two years without use, or after 30 days if you have no friends, followers or
          curated games and follow nobody. That includes your profile page.
        </p>
      </Section>

      <Section title="With a Jamful account">
        <p>Jamful's server stores:</p>
        <ul>
          <li>your username and avatar;</li>
          <li>your saved games, and which of them you curated;</li>
          <li>your friends, your friend code and the people you follow;</li>
          <li>your email address, if you sign in with an email code or a Google account;</li>
          <li>
            if you sign in with Google, X or Bluesky, the id that service gives your account, and your X or
            Bluesky handle;
          </li>
          <li>
            if you use Bluesky or another AT Protocol account, a key that lets Jamful update its own records in that
            account. It is encrypted, and deleted after you disconnect the account.
          </li>
        </ul>
        <p>
          Jamful can read what it stores. Email codes are stored hashed, work once and expire after 10 minutes. If you
          ask for a code and never use it, the address it went to is deleted within half an hour, unless it belongs to a
          Jamful account.
        </p>
      </Section>

      <Section title="What others see">
        <ul>
          <li>
            Anyone can see your username, avatar, curated games and how many followers you have, on your profile
            page. If you create your account with X or Bluesky, your username is the one you have there unless you
            change it. Jamful never shows who the followers are.
          </li>
          <li>Your saved games are not shown to other players.</li>
          <li>
            Friends see when you play a game you have curated, unless you choose Hidden. They do not see you
            playing any other game.
          </li>
          <li>
            Members of your squad see the squad's game, and whether you are ready or away. Hidden does not take
            you out of a squad.
          </li>
          <li>Anyone who has your friend code can become your friend.</li>
        </ul>
      </Section>

      <Section title="What you are playing">
        <p>
          When you play a game you have curated, Jamful sends its server the game's address (the site and path, without the
          query) and the page's title after about half a minute, and renews it while you play. It is removed when
          you leave, and expires after 12 minutes if your browser closes suddenly.
        </p>
        <p>
          A squad keeps its game's address and title. You leave it when you choose to, or a few minutes after you
          close the game, and it ends when one person is left. Invites to it expire after 30 minutes.
        </p>
      </Section>

      <Section title="AT Protocol">
        <p>
          Jamful may also keep your Jamful account on the AT Protocol, the open network behind Bluesky: either an
          account you already have and sign in with, or one Jamful makes for you.
        </p>
        <ul>
          <li>Your curated games and who you follow are public records there, which other apps can read.</li>
          <li>
            Your saved games and friends are in a private space, readable by you, Jamful and whoever runs the
            account's server. It is not encrypted.
          </li>
          <li>
            The account's identifier and handle, which includes your username for accounts Jamful makes, stay
            public even after it is deleted.
          </li>
        </ul>
      </Section>

      <Section title="Anonymous usage reports">
        <p>
          Once a day, the extension sends one report about the previous UTC day. It covers only games you have
          saved, and contains:
        </p>
        <ul>
          <li>the game's address, without the query;</li>
          <li>a play time range for that day and the number of play sessions;</li>
          <li>whether you saved or removed the game that day;</li>
          <li>
            yes or no flags: whether it was your first time playing the game, or your first this week or month,
            whether you also played it the week before, and whether it was your first active day of the week or
            month;
          </li>
          <li>how many games you have saved, as a range;</li>
          <li>your browser family and the extension version.</li>
        </ul>
        <p>
          The report has no account, username, install or device identifier, is sent without your session, and
          nothing in it is finer than a day. Local and private network addresses are never sent.
        </p>
        <p>
          The server adds it to per-game, per-day totals and does not keep the report. Totals for an address that
          few people play are deleted after 45 days.
        </p>
        <p>
          You can turn the report off in Jamful's settings. It is on by default. On Firefox, it is sent only if
          you have granted Firefox's "browsing activity" data consent.
        </p>
      </Section>

      <Section title="Browser permissions">
        <ul>
          <li>Jamful has no access to the sites you visit, and never asks for it.</li>
          <li>It can see a page's address when you click its button.</li>
          <li>In tabs it opened, it knows which game it opened.</li>
          <li>Storage keeps your games and settings, and alarms schedule background work.</li>
        </ul>
      </Section>

      <Section title="Sharing">
        <p>
          Jamful does not sell your personal information and uses no third-party analytics. It runs on Cloudflare,
          which also delivers its emails. Pictures of games Jamful knows are loaded from jamful.social. To
          limit abuse, the server uses your IP address for rate limits. Where it records one, it is only as a
          keyed hash, cleared after about two days.
        </p>
      </Section>

      <Section title="Deleting your data">
        <p>
          You can delete your account, or your data if you have no Jamful account, in the extension's settings.
          This deletes everything Jamful's server stores about you, and Jamful's records in your AT Protocol
          account. If you remove the extension without a Jamful account, delete your data first. Otherwise it
          stays until it is deleted for not being used, as above. See the{" "}
          <Link to="/tos">Terms of Service</Link> for what happens to usernames.
        </p>
      </Section>

      <Section title="Contact">
        <p>
          <a href={`mailto:${PRODUCT_METADATA.feedbackEmail}`}>{PRODUCT_METADATA.feedbackEmail}</a>
        </p>
      </Section>
    </LegalPage>
  );
}
