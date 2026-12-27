import { createFileRoute, notFound } from "@tanstack/react-router";

import { Notice, Page } from "#/components/layout";
import { BROKEN_INVITE } from "#/components/profile-page";
import { INVITE_HEAD_META, INVITE_RESPONSE_HEADERS } from "#/lib/invite-route";

function Broken() {
  return (
    <Page>
      <Notice title={BROKEN_INVITE} />
    </Page>
  );
}

/** `/add` with no code: an incomplete invite link. Renders the not-found state with a 404. */
export const Route = createFileRoute("/add/")({
  beforeLoad: () => {
    throw notFound();
  },
  headers: () => INVITE_RESPONSE_HEADERS,
  head: () => ({ meta: INVITE_HEAD_META }),
  component: Broken,
  notFoundComponent: Broken,
});
