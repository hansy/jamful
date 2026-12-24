import { Link } from "@tanstack/react-router";

import { Character } from "#/components/character";
import { Page } from "#/components/page";
import { outlineButton } from "#/lib/button-classes";

/** Site-wide 404, used as the root route's `notFoundComponent`. */
export function NotFoundPage() {
  return (
    <Page>
      <section className="flex flex-1 flex-col items-center justify-center gap-5 px-5 py-16 text-center">
        <Character seed="404" className="[&>svg]:h-24 [&>svg]:w-20" />
        <h1 className="text-3xl font-bold tracking-tight">Page not found</h1>
        <Link className={outlineButton} to="/">
          Home
        </Link>
      </section>
    </Page>
  );
}
