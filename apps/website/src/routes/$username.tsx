import { createFileRoute, notFound } from "@tanstack/react-router";

import { ProfilePage } from "#/components/profile-page";
import { isPlausibleUsername } from "#/lib/api";

/** Public profiles. Every other route wins over this one, and anything that can't be a username is a 404. */
export const Route = createFileRoute("/$username")({
  beforeLoad: ({ params }) => {
    if (!isPlausibleUsername(params.username)) throw notFound();
  },
  headers: () => ({ "X-Robots-Tag": "noindex, nofollow" }),
  head: ({ params }) => ({
    meta: [{ title: `${params.username} on Jamful` }, { name: "robots", content: "noindex,nofollow" }],
  }),
  component: ProfileRoute,
});

function ProfileRoute() {
  const { username } = Route.useParams();
  // A new page for a new person, so nothing carries over.
  return <ProfilePage key={username.toLowerCase()} username={username} />;
}
