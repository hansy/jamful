import { createFileRoute, notFound } from "@tanstack/react-router";

import { Notice, Page } from "#/components/layout";
import { BROKEN_INVITE, InvitePage } from "#/components/profile-page";
import { isPlausibleFriendCode } from "#/lib/api";
import { INVITE_HEAD_META, INVITE_RESPONSE_HEADERS } from "#/lib/invite-route";

export const Route = createFileRoute("/add/$code")({
  // Malformed codes (spaces, slashes, unicode, too long...) render the
  // not-found state with a 404 instead of calling the API. Valid-looking codes
  // are checked against the API in the browser. The page loads no third-party
  // resources.
  beforeLoad: ({ params }) => {
    if (!isPlausibleFriendCode(params.code)) throw notFound();
  },
  headers: () => INVITE_RESPONSE_HEADERS,
  head: () => ({ meta: INVITE_HEAD_META }),
  component: AddFriendRoute,
  notFoundComponent: () => (
    <Page>
      <Notice title={BROKEN_INVITE} />
    </Page>
  ),
});

function AddFriendRoute() {
  const { code } = Route.useParams();
  return <InvitePage key={code} code={code} />;
}
