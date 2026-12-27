import { createFileRoute } from "@tanstack/react-router";
import { PRODUCT_METADATA } from "@jamful/shared";

import { Page, StoreButton } from "#/components/layout";
import { useListing } from "#/lib/device";

export const Route = createFileRoute("/")({
  head: () => ({ links: [{ rel: "canonical", href: PRODUCT_METADATA.siteUrl }] }),
  component: Home,
});

function Home() {
  const listing = useListing();
  return (
    <Page footer>
      <div className="flex flex-1 flex-col items-center justify-center gap-10 py-4 lg:flex-row lg:gap-24">
        <div className="flex max-w-[480px] flex-col items-center gap-8 text-center lg:items-start lg:text-left">
          <h1 className="font-display text-[clamp(32px,4.4vw,48px)] leading-[1.12] font-bold text-balance">
            Play web games with friends
          </h1>
          <div className="min-h-11 max-sm:empty:hidden">
            <StoreButton listing={listing} />
          </div>
        </div>
        <img
          src="/popup.webp"
          width={380}
          height={572}
          alt="Jamful open on a game: friends who are playing, and Random game"
          className="h-auto w-full max-w-[380px] rounded-[14px] border border-line shadow-pop"
        />
      </div>
    </Page>
  );
}
