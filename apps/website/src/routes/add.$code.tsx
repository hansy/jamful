import { createFileRoute, notFound } from "@tanstack/react-router";

import { BrokenInvitePage, InvitePage } from "#/components/invite-page";
import { isPlausibleInviteCode } from "#/lib/invite-api";
import { INVITE_HEAD_META, INVITE_RESPONSE_HEADERS } from "#/lib/invite-route";

export const Route = createFileRoute("/add/$code")({
  // Malformed codes (spaces, slashes, unicode, too long...) render the
  // not-found state with a 404 instead of calling the API. Valid-looking codes
  // are checked against the API in the browser. The page loads no third-party
  // resources.
  beforeLoad: ({ params }) => {
    if (!isPlausibleInviteCode(params.code)) throw notFound();
  },
  headers: () => INVITE_RESPONSE_HEADERS,
  head: () => ({ meta: INVITE_HEAD_META }),
  component: AddFriendRoute,
  notFoundComponent: BrokenInvitePage,
});

function AddFriendRoute() {
  const { code } = Route.useParams();
  return <InvitePage code={code} />;
}
