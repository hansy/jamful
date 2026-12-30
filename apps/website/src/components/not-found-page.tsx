import { Link } from "@tanstack/react-router";

import { Notice, Page } from "#/components/layout";
import { buttonClass } from "#/components/ui";

/** Site-wide 404, used as the root route's `notFoundComponent`. */
export function NotFoundPage() {
  return (
    <Page>
      <Notice title="Page not found">
        <Link className={buttonClass()} to="/" reloadDocument>
          Home
        </Link>
      </Notice>
    </Page>
  );
}
