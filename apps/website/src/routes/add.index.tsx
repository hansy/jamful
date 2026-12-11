import { createFileRoute, notFound } from "@tanstack/react-router";

import { BrokenInvitePage } from "#/components/invite-page";
import { INVITE_HEAD_META, INVITE_RESPONSE_HEADERS } from "#/lib/invite-route";

/** `/add` with no code: an incomplete invite link. Renders the not-found state with a 404. */
export const Route = createFileRoute("/add/")({
  beforeLoad: () => {
    throw notFound();
  },
  headers: () => INVITE_RESPONSE_HEADERS,
  head: () => ({ meta: INVITE_HEAD_META }),
  component: BrokenInvitePage,
  notFoundComponent: BrokenInvitePage,
});
