import { createFileRoute } from "@tanstack/react-router";
import { PRODUCT_METADATA } from "@jamful/shared";

import { LegalPage, Section } from "#/components/legal-page";

export const Route = createFileRoute("/privacy")({ component: PrivacyPage });

function PrivacyPage() {
  return (
    <LegalPage title="Privacy Policy" updated="December 31, 2026">
      <Section title="What Jamful sees">
        <p>
          Jamful has no access to the sites you visit. It sees a page's address only when you click its button, and knows
          which games it opened for you.
        </p>
      </Section>

      <Section title="What Jamful stores">
        <p>Your saved games, avatar and settings stay in your browser.</p>
        <p>Once you add a friend, curate a game or follow someone, Jamful's server stores:</p>
        <ul>
          <li>your username and avatar;</li>
          <li>the games you curate;</li>
          <li>your friends, squad and the people you follow;</li>
          <li>the game you are playing, while you play it, if you curated it or are in a squad.</li>
        </ul>
        <p>With a Jamful account, it also stores:</p>
        <ul>
          <li>all your saved games;</li>
          <li>what you sign in with: your email address, or your Google, X or Bluesky account.</li>
        </ul>
      </Section>

      <Section title="What others see">
        <ul>
          <li>Everyone: your username, avatar, curated games and follower count.</li>
          <li>Friends: when you play a game you curated, unless you choose Hidden.</li>
          <li>Your squad: the squad's game, and whether you are ready or away.</li>
        </ul>
        <p>Other players never see your saved games.</p>
      </Section>

      <Section title="Usage stats">
        <p>
          If you agree, Jamful collects anonymous data on how players use it, like which games they save and play. It never
          includes your username, your email address, anything you type or other sites you visit.
        </p>
        <p>
          PostHog, an analytics service, keeps it in the US for a year, under a random id and without your IP address.
          Jamful itself only keeps a count for each game. You can turn this off in settings at any time.
        </p>
      </Section>

      <Section title="AT Protocol">
        <p>
          Your Jamful account may also be on the AT Protocol, the open network behind Bluesky. There, your curated games and
          who you follow are public. Your saved games and friends are private but not encrypted, so whoever runs that
          account's server can read them.
        </p>
      </Section>

      <Section title="Sharing">
        <p>
          Jamful does not sell your personal information. It runs on Cloudflare. Your IP address is used only to limit abuse,
          and is cleared after about two days.
        </p>
      </Section>

      <Section title="Deleting your data">
        <p>
          You can delete everything Jamful stores about you in settings. Without a Jamful account, do this before you remove
          the extension, or it stays for up to two years.
        </p>
        <p>
          An AT Protocol handle stays public after you delete your account. Usage stats can't be deleted, since nothing links
          them to you.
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
