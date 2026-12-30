import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { PRODUCT_METADATA } from "@jamful/shared";

import { buttonClass, Logo, Toaster } from "#/components/ui";
import { useNarrow, type Listing } from "#/lib/device";

function Brand() {
  const narrow = useNarrow();
  return (
    <header className="flex h-14 flex-none items-center sm:h-[33px]">
      {/* A whole page load: the homepage's styles would stay behind on the next page. */}
      <Link to="/" reloadDocument className="inline-flex min-h-11 items-center gap-2.5 font-display text-lg font-bold sm:gap-3 sm:text-[22px]">
        <Logo size={narrow ? 24 : 28} />
        Jamful
      </Link>
    </header>
  );
}

const LINK = "inline-flex min-h-11 min-w-11 items-center hover:text-ink hover:underline underline-offset-4";

function Footer() {
  return (
    <footer className="mt-auto flex justify-center text-[13px] text-muted">
      <nav className="flex gap-6" aria-label="Footer">
        <Link className={LINK} to="/privacy">
          Privacy
        </Link>
        <Link className={LINK} to="/tos">
          Terms
        </Link>
        <a className={LINK} href={PRODUCT_METADATA.repositoryUrl}>
          GitHub
        </a>
      </nav>
    </footer>
  );
}

/** The logo and the page under it. */
export function Page({ children, footer }: { children: ReactNode; footer?: boolean }) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-[1200px] flex-col gap-[18px] px-4 pt-1 pb-6 sm:gap-7 sm:px-8 sm:py-7">
      <Brand />
      <main className="flex flex-1 flex-col gap-[18px] sm:gap-7">{children}</main>
      {footer ? <Footer /> : null}
      <Toaster />
    </div>
  );
}

/** A page that has one thing to say. */
export function Notice({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-5 pt-24 text-center sm:pt-40">
      <Logo size={64} />
      <h1 className="font-display text-[22px] font-bold text-balance">{title}</h1>
      {children}
    </div>
  );
}

/** To the store. On a phone there is nothing to install, so no button. */
export function StoreButton({ listing, onPress }: { listing: Listing | null; onPress?: () => void }) {
  if (!listing) return null;
  return (
    <a className={buttonClass("amber")} href={listing.href} target="_blank" rel="noopener noreferrer" onClick={onPress}>
      {listing.label}
    </a>
  );
}
