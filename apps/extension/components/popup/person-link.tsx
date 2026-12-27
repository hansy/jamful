import type { ReactNode } from "react";
import type { UserPreview } from "@jamful/shared";
import { avatarOf, type Avatar } from "@jamful/avatar";
import { openProfile, profileUrl } from "../../lib/client";
import { cn, Person } from "../ui";
import { showError } from "./work";

const avatars = new WeakMap<UserPreview, Avatar>();

/** The same object for the same person, so that a list does not draw everyone again. */
export function avatarFor(user: UserPreview): Avatar {
  let avatar = avatars.get(user);
  if (!avatar) avatars.set(user, (avatar = avatarOf(user)));
  return avatar;
}

type ProfileLinkProps = { user: UserPreview; className?: string; children: ReactNode };

/** Opens someone's profile page. */
export function ProfileLink({ user, className, children }: ProfileLinkProps) {
  return (
    <a
      href={profileUrl(user.username)}
      target="_blank"
      rel="noreferrer"
      draggable={false}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        void openProfile(user.username).catch(showError);
      }}
      className={cn("flex min-w-0 flex-1 items-center rounded-row", className)}
    >
      {children}
    </a>
  );
}

/** Someone's avatar and name, which open their profile page. */
export function PersonLink({ user }: { user: UserPreview }) {
  return (
    <ProfileLink user={user} className="gap-3">
      <Person avatar={avatarFor(user)} />
      <span className="min-w-0 truncate text-[15px] font-semibold">{user.username}</span>
    </ProfileLink>
  );
}
