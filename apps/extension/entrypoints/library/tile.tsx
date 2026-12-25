import * as Menu from "@radix-ui/react-dropdown-menu";
import { formatPlayTime, type LikeRecord } from "@jamful/extension-core";
import type { UserPreview } from "@jamful/shared";
import {
  canTrackUrl,
  openGame,
  requestTrackingPermission,
  unlike,
  updateLike,
} from "../../lib/client";
import { Character } from "../../components/character";
import { GameCover } from "../../components/game-cover";
import { Dots, Pin } from "../../components/icons";

export type Removed = NonNullable<Awaited<ReturnType<typeof unlike>>>;

export function Tile({
  like,
  friend,
  onRemoved,
  onError,
}: {
  like: LikeRecord;
  /** A friend playing it now. */
  friend: UserPreview | null;
  onRemoved: (r: Removed) => void;
  onError: (action: Promise<unknown>) => void;
}) {
  // Only when the site permission was taken away after the game was added.
  const needsPermission = !like.trackingEnabled && canTrackUrl(like.url);
  const time = like.totalPlayMs > 0 ? formatPlayTime(like.totalPlayMs) : null;

  return (
    <li className="book">
      <div className="stand">
        <a
          href={like.url}
          className="cover"
          aria-label={`Play ${like.title}`}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            onError(openGame(like.url));
          }}
        >
          <GameCover coverId={like.coverId} url={like.url} title={like.title} iconUrl={like.iconUrl} />
        </a>
        <button
          type="button"
          className="corner left-2.5"
          aria-label={`Pin ${like.title}`}
          aria-pressed={like.pinned}
          onClick={() => onError(updateLike(like.id, { pinned: !like.pinned }))}
        >
          <span>
            <Pin filled={like.pinned} />
          </span>
        </button>
        <Menu.Root modal={false}>
          <Menu.Trigger className="corner right-2.5" aria-label={`More for ${like.title}`}>
            <span>
              <Dots />
            </span>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content align="end" sideOffset={2} collisionPadding={8} className="menu">
              {needsPermission ? (
                // Gesture-bound: asks before any await.
                <Menu.Item className="menu-item" onSelect={() => onError(requestTrackingPermission(like))}>
                  Allow on this site
                </Menu.Item>
              ) : null}
              <Menu.Item
                className="menu-item"
                onSelect={() =>
                  onError(
                    unlike(like.id).then((r) => {
                      if (r) onRemoved(r);
                    }),
                  )
                }
              >
                Remove
              </Menu.Item>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </div>
      <div className="px-2.5 pt-2">
        <h2 className="truncate font-semibold" title={like.title}>
          {like.title}
        </h2>
        {time ? <p className="text-[13px] text-mid">{time}</p> : null}
        {friend ? (
          <p className="mt-1 flex items-center gap-2 text-[13px] font-semibold">
            <span className="grid h-7 w-6 place-items-center">
              <span className="scale-[0.6]">
                <Character seed={friend.username} />
              </span>
            </span>
            <span className="truncate">{friend.username}</span>
          </p>
        ) : null}
      </div>
    </li>
  );
}
