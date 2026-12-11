import { Link } from "@tanstack/react-router";

import { SiteFooter } from "#/components/site-footer";
import { SiteHeader } from "#/components/site-header";
import { buttonVariants } from "#/components/ui/button";
import { cn } from "#/lib/utils";

/** Site-wide 404, used as the root route's `notFoundComponent`. */
export function NotFoundPage() {
  return (
    <main className="flex min-h-screen flex-col">
      <SiteHeader maxWidth="max-w-4xl" />
      <section className="mx-auto flex w-full max-w-md flex-1 flex-col items-center justify-center gap-6 px-6 py-16 text-center">
        <div className="flex flex-col gap-2">
          <p className="text-sm font-medium text-muted-foreground">404</p>
          <h1 className="text-3xl font-semibold tracking-tight">Page not found</h1>
          <p className="leading-7 text-muted-foreground">
            This page doesn't exist. Check the link, or head back to the homepage.
          </p>
        </div>
        <Link className={cn(buttonVariants({ variant: "outline", size: "lg" }))} to="/">
          Go to homepage
        </Link>
      </section>
      <SiteFooter maxWidth="max-w-4xl" />
    </main>
  );
}
