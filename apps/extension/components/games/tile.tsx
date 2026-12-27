import { memo, type MouseEvent, type ReactNode } from "react";
import { avatarOf } from "@jamful/avatar";
import { formatPlayTime, type LikeRecord } from "@jamful/extension-core";
import type { DiscoverResponse, UserPreview } from "@jamful/shared";
import { Clock, cn, Cover, Hint, IconButton, NameBox, Person, Pin, Plus, Star, Trash } from "../ui";

export type DiscoverGame = DiscoverResponse["games"][number];

/** Shown when the tile is pointed at or holds the focus, and always where nothing can point. */
const ON_HOVER =
  "opacity-0 transition-opacity duration-100 group-hover/tile:opacity-100 group-has-focus-visible/tile:opacity-100 [@media(hover:none)]:opacity-100";

/** The picture, the whole of which plays the game, with `children` laid over it. */
function Shell({
  url,
  title,
  large,
  coverId,
  cover,
  iconUrl,
  onPlay,
  overlay,
  children,
}: {
  url: string;
  title: string;
  large?: boolean;
  coverId?: string | null;
  cover?: string | null;
  iconUrl?: string | null;
  onPlay: () => void;
  /** Stacked at the bottom left. */
  overlay: ReactNode;
  children?: ReactNode;
}) {
  const radius = large ? "rounded-card" : "rounded-tile";
  const play = (e: MouseEvent) => {
    // Left to the browser, these open it in another tab or window.
    if (e.metaKey || e.ctrlKey || e.shiftKey) return;
    e.preventDefault();
    onPlay();
  };
  return (
    <div className="group/tile @container relative size-full">
      <Cover
        url={url}
        title={title}
        coverId={coverId}
        cover={cover}
        iconUrl={iconUrl}
        className={cn("size-full", radius)}
      />
      <a
        href={url}
        data-act="play"
        aria-label={`Play ${title}`}
        title={title}
        onClick={play}
        draggable={false}
        className={cn("absolute inset-0", radius)}
      />
      <div className="pointer-events-none absolute inset-x-2 bottom-2 flex flex-col items-start gap-1.5">{overlay}</div>
      {children}
    </div>
  );
}

function Name({ title, large }: { title: string; large?: boolean }) {
  return large ? (
    <div dir="auto" className="min-w-0 truncate rounded-lg bg-ground px-2.5 py-1 font-display text-[17px] leading-[22px] font-bold">
      {title}
    </div>
  ) : (
    <NameBox className="max-w-full">{title}</NameBox>
  );
}

/** A 32px button on a picture, with a larger area to touch. */
function Corner({ className, children }: { className: string; children: ReactNode }) {
  return <div className={cn("absolute top-2 flex", className)}>{children}</div>;
}
const HIT = "after:absolute after:-inset-1";

export type SavedActions = {
  play: (like: LikeRecord) => void;
  star: (like: LikeRecord) => void;
  pin: (like: LikeRecord) => void;
  remove: (like: LikeRecord) => void;
  profile: (username: string) => void;
};

export const SavedTile = memo(function SavedTile({
  like,
  curated,
  large,
  friends,
  actions,
}: {
  like: LikeRecord;
  curated: boolean;
  large: boolean;
  /** Friends playing it now. */
  friends: UserPreview[] | undefined;
  actions: SavedActions;
}) {
  const { title } = like;
  const friend = friends?.[0];
  return (
    <Shell
      url={like.url}
      title={title}
      large={large}
      cover={like.cover}
      coverId={like.coverId}
      iconUrl={like.iconUrl}
      onPlay={() => actions.play(like)}
      overlay={
        <>
          {friend ? (
            <button
              type="button"
              data-act="friend"
              onClick={() => actions.profile(friend.username)}
              className="pointer-events-auto relative flex h-[26px] max-w-full items-center gap-1.5 rounded-full bg-ground pr-2.5 pl-[3px] text-xs font-semibold"
            >
              <Person avatar={avatarOf(friend)} size={22} playing />
              <span className="truncate">{friend.username}</span>
              {friends.length > 1 ? <span className="text-ink-soft">+{friends.length - 1}</span> : null}
            </button>
          ) : null}
          <div className="flex w-full justify-between gap-2">
            <Name title={title} large={large} />
            {like.totalPlayMs > 0 ? (
              <div className="ml-auto flex shrink-0 items-center gap-1 rounded-lg bg-ground px-2 py-1 text-xs text-muted">
                <Clock />
                {formatPlayTime(like.totalPlayMs)}
              </div>
            ) : null}
          </div>
        </>
      }
    >
      <Corner className="left-2 gap-1.5">
        <IconButton
          tone="cover"
          size="xs"
          data-act="star"
          aria-label={`Curated: ${title}`}
          aria-pressed={curated}
          onClick={() => actions.star(like)}
          className={cn(HIT, !curated && ON_HOVER)}
        >
          <Star filled={curated} size={17} />
        </IconButton>
        <IconButton
          tone="cover"
          size="xs"
          data-act="pin"
          aria-label={`Pin ${title}`}
          aria-pressed={like.pinned}
          onClick={() => actions.pin(like)}
          className={cn(HIT, ON_HOVER)}
        >
          <Pin filled={like.pinned} />
        </IconButton>
      </Corner>
      <Corner className="right-2">
        <IconButton
          tone="cover"
          size="xs"
          data-act="remove"
          aria-label={`Remove ${title}`}
          onClick={() => actions.remove(like)}
          className={cn(HIT, ON_HOVER)}
        >
          <Trash />
        </IconButton>
      </Corner>
    </Shell>
  );
});

export type DiscoverActions = {
  play: (game: DiscoverGame) => void;
  save: (game: DiscoverGame) => void;
  profile: (username: string) => void;
};

/** Faces shown before the rest are only counted: one fewer on a small tile, whose middle has to stay free to play. */
const FACES = 3;
const SMALL = { hidden: "@max-[199px]:hidden", only: "@min-[200px]:hidden" };

/** Names listed before the rest are only counted. */
const NAMES = 10;

/** "+3", and who they are when pointed at. */
function More({ people, className }: { people: UserPreview[]; className: string }) {
  const names = people.slice(0, NAMES).map((p) => p.username);
  if (people.length > NAMES) names.push(`${people.length - NAMES} more`);
  const text = names.join(", ");
  return (
    <Hint text={text} delay={100}>
      <span
        role="img"
        aria-label={text}
        tabIndex={0}
        className={cn("pointer-events-auto rounded-full px-1.5 py-1 text-xs font-semibold text-ink-soft", className)}
      >
        +{people.length}
      </span>
    </Hint>
  );
}

export const DiscoverTile = memo(function DiscoverTile({
  game,
  playing,
  actions,
}: {
  game: DiscoverGame;
  /** Ids of friends playing it now, joined by spaces. */
  playing: string;
  actions: DiscoverActions;
}) {
  const live = new Set(playing.split(" "));
  // Those playing it now come first, so their dot is seen.
  const people = [...game.people].sort((a, b) => Number(live.has(b.id)) - Number(live.has(a.id)));
  const more = people.length - FACES;
  return (
    <Shell
      url={game.url}
      title={game.title}
      cover={game.cover}
      onPlay={() => actions.play(game)}
      overlay={
        <>
          {people.length ? (
            <div
              className={cn(
                "flex h-[30px] items-center gap-0.5 rounded-full bg-ground pl-[3px]",
                more > 0 ? "pr-0.5" : more === 0 ? "pr-[3px] @max-[199px]:pr-0.5" : "pr-[3px]",
              )}
            >
              {people.slice(0, FACES).map((person, i) => (
                <Hint key={person.id} text={person.username} delay={100}>
                  <button
                    type="button"
                    data-act="face"
                    aria-label={live.has(person.id) ? `${person.username}, playing` : person.username}
                    onClick={() => actions.profile(person.username)}
                    className={cn("pointer-events-auto relative rounded-full", i === FACES - 1 && SMALL.hidden)}
                  >
                    <Person avatar={avatarOf(person)} size={24} playing={live.has(person.id)} />
                  </button>
                </Hint>
              ))}
              {more > 0 ? <More people={people.slice(FACES)} className={SMALL.hidden} /> : null}
              {more >= 0 ? <More people={people.slice(FACES - 1)} className={SMALL.only} /> : null}
            </div>
          ) : null}
          <Name title={game.title} />
        </>
      }
    >
      <Corner className="right-2">
        <button
          type="button"
          data-act="save"
          aria-label={`Save ${game.title}`}
          onClick={() => actions.save(game)}
          className={cn(
            "relative flex h-8 items-center gap-1.5 rounded-full bg-ground pr-3 pl-2.5 text-[13px] font-semibold @max-[199px]:w-8 @max-[199px]:justify-center @max-[199px]:p-0",
            HIT,
            ON_HOVER,
          )}
        >
          <Plus size={15} />
          <span className={SMALL.hidden}>Save</span>
        </button>
      </Corner>
    </Shell>
  );
});
