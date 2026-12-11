import type { ReactNode } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";

import { SiteFooter } from "#/components/site-footer";
import { SiteHeader } from "#/components/site-header";
import { Separator } from "#/components/ui/separator";

export const Route = createFileRoute("/tos")({ component: TermsPage });

function TermsPage() {
  return (
    <main className="min-h-screen">
      <SiteHeader maxWidth="max-w-4xl" />

      <article className="mx-auto flex w-full max-w-3xl flex-col gap-10 px-6 py-16">
        <div className="flex flex-col gap-3">
          <p className="text-sm text-muted-foreground">
            Last updated December 8, 2026
          </p>
          <h1 className="text-4xl font-semibold tracking-tight">
            Terms of Service
          </h1>
          <p className="text-lg leading-8 text-muted-foreground">
            These terms describe the basic rules for using Jamful, a browser
            extension and API for saving the web games you play and seeing what
            your friends are playing.
          </p>
        </div>

        <TermsSection title="Using Jamful">
          <p>
            You may use Jamful to like and organize web games in your browser,
            add friends, and share the liked games you are currently playing
            with them. Saving games works without an account.
          </p>
          <p>
            You are responsible for your browser, your Jamful account, any email
            address or X account you connect to it, and any activity performed
            through your Jamful session.
          </p>
        </TermsSection>

        <TermsSection title="Accounts">
          <p>
            Jamful creates an account when you choose Get started in the
            extension's Friends view or accept an invite link, with a randomly
            generated username. You can verify an email address
            or link an X account to claim a custom username and to recover your
            account later. If you have done neither and lose the extension's
            data, Jamful may not be able to restore your account.
          </p>
          <p>
            You can delete your account at any time from the extension. Deleting
            it removes your account and everything attached to it from Jamful's
            servers, as described in the{" "}
            <Link className="underline underline-offset-4" to="/privacy">
              Privacy Policy
            </Link>
            .
          </p>
        </TermsSection>

        <TermsSection title="Usernames">
          <p>
            Usernames are unique. Custom usernames are 3 to 20 characters of
            lowercase letters, numbers and underscores, and require a verified
            email address or a linked X account.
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
        </TermsSection>

        <TermsSection title="Friends, invites and presence">
          <p>
            Anyone who knows your exact username can send you a friend request,
            unless you limit requests to invite links only. Requests become
            friendships only when you accept them.
          </p>
          <p>
            Your invite link works differently: anyone who opens it while it is
            valid can become your friend without a request step. Share it only
            with people you want as friends. Links expire after 7 days, and you
            can reset yours at any time to stop the old one working.
          </p>
          <p>
            Friends can see which of your liked games you are playing, with a
            link to the game. You control this with each game's sharing switch
            and with invisible mode. You can remove friends and block people at
            any time.
          </p>
        </TermsSection>

        <TermsSection title="Games and third-party services">
          <p>
            Jamful works with web games on any site. Jamful does not make, host
            or control those games, and the Play links Jamful shows open the
            game's own website.
          </p>
          <p>
            Games, X, GitHub, browser stores, and other third-party services are
            not controlled by Jamful. Their own terms and policies apply.
          </p>
        </TermsSection>

        <TermsSection title="Acceptable use">
          <p>
            Do not misuse Jamful, interfere with the service, attempt to access
            another user's account, scrape or overload the API, or use Jamful to
            harass others, including through friend requests or usernames.
          </p>
        </TermsSection>

        <TermsSection title="Service availability">
          <p>
            Jamful is provided as-is and may change, break, or become
            unavailable. We may update, limit, or discontinue parts of the
            service as the product develops.
          </p>
        </TermsSection>

        <TermsSection title="Contact">
          <p>
            Questions or feedback can be sent to{" "}
            <a
              className="underline underline-offset-4"
              href="mailto:feedback@jamful.social"
            >
              feedback@jamful.social
            </a>
            .
          </p>
        </TermsSection>
      </article>

      <SiteFooter maxWidth="max-w-4xl" />
    </main>
  );
}

function TermsSection({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="flex flex-col gap-4">
      <Separator />
      <h2 className="text-xl font-semibold">{title}</h2>
      <div className="flex flex-col gap-4 leading-7 text-muted-foreground">
        {children}
      </div>
    </section>
  );
}
