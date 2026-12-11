"use client";

import { Link, createFileRoute } from "@tanstack/react-router";
import { PRODUCT_METADATA } from "@jamful/shared";
import { Plus } from "lucide-react";

import { Badge } from "#/components/ui/badge";
import { buttonVariants } from "#/components/ui/button";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "#/components/ui/accordion";
import { SiteFooter } from "#/components/site-footer";
import { SiteHeader } from "#/components/site-header";
import { cn } from "#/lib/utils";

export const Route = createFileRoute("/")({ component: Home });

const steps = [
  {
    title: "Like any web game",
    body: "Click the Jamful button on any game page to save it to your library. No account needed.",
  },
  {
    title: "Keep your shelf organized",
    body: "Search, sort, tag and pin your games. Jamful counts play time on your device.",
  },
  {
    title: "Play with friends",
    body: "Add friends by username or invite link, see what they are playing, and jump in.",
  },
];

const faqs = [
  {
    question: "Do I need an account?",
    answer: (
      <>
        No. Liking games and your library work without one, and they stay in
        your browser. Jamful creates an account only when you choose Get
        started in the Friends view or accept an invite link, with a random
        username. Verify an email address or link X if
        you want to claim your own username.
      </>
    ),
  },
  {
    question: "What games work with Jamful?",
    answer: (
      <>
        Any game that runs in a web page. If you can play it in a browser tab,
        you can like it and add it to your library.
      </>
    ),
  },
  {
    question: "What do my friends see?",
    answer: (
      <>
        Only your friends can see what you are playing, and only for games you
        have liked with sharing turned on. You can turn sharing off per game or go
        invisible at any time.
      </>
    ),
  },
  {
    question: "Does Jamful track my browsing?",
    answer: (
      <>
        No. Jamful only sees the page you are on when you click its toolbar
        button, and only asks for access to the sites of games you like. Your likes, covers, tags
        and exact play time never leave your browser. Jamful sends one anonymous
        usage report a day, which you can turn off. Read the{" "}
        <Link className="underline underline-offset-4" to="/privacy">
          privacy policy
        </Link>{" "}
        for the details.
      </>
    ),
  },
  {
    question: "Where can I submit feedback?",
    answer: (
      <a
        className="underline underline-offset-4"
        href={`mailto:${PRODUCT_METADATA.feedbackEmail}`}
      >
        {PRODUCT_METADATA.feedbackEmail}
      </a>
    ),
  },
];

function Home() {
  const extensionLinkClassName = cn(buttonVariants({ size: "lg" }));

  return (
    <main className="min-h-screen">
      <SiteHeader>
        <a
          className={cn(buttonVariants())}
          href={PRODUCT_METADATA.chromeStoreUrl}
          rel="noreferrer"
          target="_blank"
        >
          <Plus data-icon="inline-start" />
          Add extension
        </a>
      </SiteHeader>

      <section className="mx-auto grid w-full max-w-6xl items-center gap-10 px-6 py-12 lg:grid-cols-[1fr_520px] lg:py-20">
        <div className="flex flex-col items-start gap-6">
          <Badge variant="secondary">Works on any web game</Badge>
          <div className="flex flex-col gap-4">
            <h1 className="max-w-2xl text-5xl font-semibold tracking-tight text-balance md:text-6xl">
              Save the web games you play. See what friends are playing.
            </h1>
            <p className="max-w-xl text-lg text-muted-foreground text-pretty">
              Jamful is a browser extension that keeps a shelf of the web games
              you love and shows you when friends are playing, so you can jump
              in. No account needed to start.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <a
              className={extensionLinkClassName}
              href={PRODUCT_METADATA.chromeStoreUrl}
              rel="noreferrer"
              target="_blank"
            >
              <Plus data-icon="inline-start" />
              Add extension
            </a>
            <a
              className={cn(buttonVariants({ variant: "outline", size: "lg" }))}
              href="#how-it-works"
            >
              How it works
            </a>
          </div>
        </div>

        <div id="extension" className="relative">
          <img
            src={PRODUCT_METADATA.extensionPreviewPath}
            alt="Jamful browser extension preview showing friends playing web games"
            className="w-full rounded-3xl border border-border bg-muted/30 shadow-2xl"
          />
        </div>
      </section>

      <section
        id="how-it-works"
        className="mx-auto w-full max-w-6xl scroll-mt-8 px-6 py-16"
      >
        <h2 className="mb-10 text-center text-4xl font-semibold tracking-tight md:text-5xl">
          How it works
        </h2>
        <ol className="grid gap-4 md:grid-cols-3">
          {steps.map((step, index) => (
            <li
              key={step.title}
              className="flex flex-col gap-3 rounded-3xl border border-border bg-muted/30 p-6"
            >
              <span className="text-sm font-medium text-muted-foreground">
                {index + 1}
              </span>
              <h3 className="text-xl font-semibold tracking-tight">
                {step.title}
              </h3>
              <p className="leading-7 text-muted-foreground">{step.body}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto w-full max-w-4xl px-6 py-16">
        <h2 className="mb-10 text-center text-4xl font-semibold tracking-tight md:text-5xl">
          FAQ
        </h2>
        <Accordion
          defaultValue={faqs[0] ? [faqs[0].question] : []}
          className="border-t"
        >
          {faqs.map((faq) => (
            <AccordionItem key={faq.question} value={faq.question}>
              <AccordionTrigger className="py-6 text-lg font-semibold no-underline hover:no-underline md:text-xl">
                {faq.question}
              </AccordionTrigger>
              <AccordionContent className="pb-6 text-base leading-7 text-muted-foreground">
                {faq.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      <SiteFooter />
    </main>
  );
}
