import { Avatar } from "@jamful/avatar/react";
import type { Avatar as AvatarData } from "@jamful/avatar";
import { cn } from "./cn";

/**
 * Someone, as their avatar. 42px in lists, 22 in a chip on a game, 48 in settings, 72 on a profile.
 * `playing` adds the green dot, `faded` is for friends who are away, `card` is for on a card.
 */
export function Person({
  avatar,
  size = 42,
  playing,
  faded,
  gear,
  card,
  className,
}: {
  avatar: AvatarData;
  size?: number;
  playing?: boolean;
  faded?: boolean;
  gear?: boolean;
  card?: boolean;
  className?: string;
}) {
  return (
    <span className={cn("relative block shrink-0", className)} style={{ width: size, height: size }}>
      <Avatar avatar={avatar} size={size} gear={gear} className={faded ? "opacity-45" : undefined} />
      {playing ? (
        <span
          role="img"
          aria-label="Playing"
          className={cn("absolute -right-px -bottom-px size-2.5 rounded-full border-2 bg-live", card ? "border-surface" : "border-ground")}
        />
      ) : null}
    </span>
  );
}
