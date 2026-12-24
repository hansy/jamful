import { Link, createFileRoute } from "@tanstack/react-router";
import { PRODUCT_METADATA } from "@jamful/shared";

import { LegalPage, Section } from "#/components/legal-page";

export const Route = createFileRoute("/privacy")({ component: PrivacyPage });

function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="December 23, 2026">
      <p className="leading-7">
        Jamful is a browser extension for hopping between tiny web games and seeing who else is on them.
      </p>

      <Section title="Kept in your browser">
        <p>
          Your likes, muted people, play time and settings stay in your browser. Liking a game never needs an
          account. Removing the extension removes them.
        </p>
        <p>Pictures of games on Jamful's own list are loaded from jamful.social when they are shown.</p>
      </Section>

      <Section title="Who is on a game">
        <p>
          When you are on a game Jamful knows (one from its game list, or one you liked), Jamful tells its server
          the game's address (the site and path, without the query) so you can be counted there and see who else
          is there.
        </p>
        <ul>
          <li>Signed out, you are a random id that changes on each visit.</li>
          <li>Signed up, people on the same game see your username.</li>
          <li>The Hidden setting stops this. You can turn it on at any time.</li>
        </ul>
        <p>
          A visit is reported after about half a minute on a game, renewed about every 10 minutes, and ended when
          you leave. If your browser closes suddenly, it expires within 12 minutes.
        </p>
      </Section>

      <Section title="Chat">
        <p>Anyone on a game can read its chat, so treat every message as public.</p>
        <ul>
          <li>Posting needs an account with a confirmed email address.</li>
          <li>Each room keeps its last 50 messages, for up to 24 hours.</li>
          <li>Links are not allowed.</li>
          <li>Muting someone is saved in your browser.</li>
          <li>
            If you report someone, we keep the report: who sent it, who it is about, the game and the message.
          </li>
        </ul>
      </Section>

      <Section title="Friends">
        <p>
          Friends see the game you are playing only if you have liked it and sharing is on for it. The page's
          title may be sent with its address, so the game has a name.
        </p>
      </Section>

      <Section title="Your account">
        <p>For an account, Jamful's server stores:</p>
        <ul>
          <li>your username;</li>
          <li>
            a keyed hash of your email address. The address itself is not stored and Jamful cannot read it back;
          </li>
          <li>your friends, friend requests and blocked people;</li>
          <li>your invite link codes. Anyone who opens your invite link can see your username.</li>
        </ul>
        <p>Email codes are stored hashed, work once and expire after 10 minutes.</p>
      </Section>

      <Section title="Browser permissions">
        <ul>
          <li>Installing Jamful gives it no access to the game sites you visit.</li>
          <li>It can see a page's address when you click its button.</li>
          <li>In tabs it opened, it knows which game it opened.</li>
          <li>
            If you are signed in and like a game, your browser asks whether Jamful may see that one site, so you
            show as playing when you go there on your own. Saying no keeps the like.
          </li>
          <li>Storage keeps your likes and settings, and alarms schedule background work.</li>
        </ul>
      </Section>

      <Section title="Anonymous usage statistics">
        <p>
          Once a day, the extension sends one report about the previous UTC day. It covers only games you have
          liked, and contains:
        </p>
        <ul>
          <li>the game's address, without the query;</li>
          <li>a play time range for that day and the number of play sessions;</li>
          <li>whether you liked or unliked the game that day;</li>
          <li>
            yes or no flags: whether it was your first time playing the game, or your first this week or month,
            whether you also played it the week before, and whether it was your first active day of the week or
            month;
          </li>
          <li>how many games you have liked and how many have tracking allowed, as ranges;</li>
          <li>your browser family and the extension version.</li>
        </ul>
        <p>
          The report has no account, username, install or device identifier, is sent without your session, and
          nothing in it is finer than a day. Local and private network addresses are never sent.
        </p>
        <p>
          The server adds it to per-game, per-day totals and does not keep the report. Totals for an address that
          few people play are deleted after 45 days. We use the totals to see which games are popular, how long
          people play and whether they come back, and later to give game developers basic numbers.
        </p>
        <p>
          You can turn the report off in Jamful's settings. It is on by default. On Firefox, it is sent only if
          you have granted Firefox's "browsing activity" data consent.
        </p>
      </Section>

      <Section title="Sharing">
        <p>
          Jamful does not sell your personal information and uses no third-party analytics. It runs on Cloudflare,
          which also delivers its emails. To limit abuse, the server uses your IP address for rate limits. Where it
          records one, it is only as a keyed hash, cleared after about two days.
        </p>
      </Section>

      <Section title="Deleting your data">
        <p>
          You can delete your account from the extension's settings. This removes your username, email hash,
          friends, friend requests, blocks and invite links, and the reports about you. Reports you sent are kept
          without your account. Chat messages you posted are gone within about a day.
        </p>
        <p>
          Invite links stop working after 7 days. See the <Link to="/tos">Terms of Service</Link> for username
          rules.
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
