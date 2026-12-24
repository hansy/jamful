import { Link } from "@tanstack/react-router";
import { PRODUCT_METADATA } from "@jamful/shared";

const LINK = "inline-flex min-h-11 min-w-11 items-center hover:text-ink hover:underline underline-offset-4";

export function SiteFooter({ note }: { note?: string }) {
  return (
    <footer className="mx-auto flex w-[min(1160px,100%-40px)] flex-none flex-wrap items-center justify-between gap-x-6 py-3 text-[13px] text-mid">
      <p>{note}</p>
      <nav className="ml-auto flex gap-5" aria-label="Footer">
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
