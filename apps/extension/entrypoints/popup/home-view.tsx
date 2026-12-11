import { useEffect, useRef, useState } from "react";
import { playUrlForEntry, type LikeRecord } from "@jamful/extension-core";
import {
  addCurrentTabAsGame,
  openGame,
  openLibrary,
  openUrl,
  requestTrackingPermission,
  restoreLike,
  startSocial,
  unlike,
  type CurrentTab,
} from "../../lib/client";
import { useAccount, useCurrentTab, useFriendsWithPresence, useLikes, useStoreLoaded } from "../../lib/hooks";
import { likesStore } from "../../lib/stores";
import { Avatar } from "../../components/avatar";
import { useConfirm } from "../../components/confirm";
import { Cover } from "../../components/cover";
import { Presence } from "../../components/presence";
import { hostOf } from "../../components/format";
import { Heart, PersonPlus, PlayIcon, Plus } from "../../components/icons";
import { Button, ErrorLine, IconButton, NameBox, SectionLabel } from "../../components/ui";
import { useAction } from "../../components/use-action";

type Ready = Extract<CurrentTab, { status: "ready" }>;
type Removed = NonNullable<Awaited<ReturnType<typeof unlike>>>;

const UNDO_MS = 8000;

export function HomeView({ pending, onFriends }: { pending: number; onFriends: () => void }) {
  const [removed, setRemoved] = useState<Removed | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const { tab, like, reload } = useCurrentTab();
  const likesLoaded = useStoreLoaded(likesStore);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const offerUndo = (r: Removed) => {
    setRemoved(r);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setRemoved(null), UNDO_MS);
  };

  // Nothing is drawn until the page and the likes are known, so nothing jumps when they arrive.
  if (!tab || !likesLoaded) return null;

  return (
    <>
      <CurrentGame tab={tab} like={like} reload={reload} onRemoved={offerUndo} />
      <FriendsSection pending={pending} onFriends={onFriends} />
      {/* Floats over the popup's bottom edge, so showing or hiding it moves nothing. */}
      <Presence show={removed != null} ms={130}>
        {(leaving) => (
          <div
            data-leaving={leaving}
            className="toast absolute inset-x-4 bottom-3 z-30 flex h-11 items-center rounded-full border border-line bg-raised pr-1 pl-4 text-sm font-semibold shadow-pop"
          >
            <span className="grow">Removed</span>
            <Button
              variant="ghost"
              className="h-9 text-amber"
              onClick={() => {
                const r = removed;
                if (!r) return;
                setRemoved(null);
                window.clearTimeout(timer.current);
                // Gesture-bound: asks for the site permission back before any await.
                void restoreLike(r)
                  .then(reload)
                  .catch(() => undefined);
              }}
            >
              Undo
            </Button>
          </div>
        )}
      </Presence>
    </>
  );
}

/** The page you're on as one compact row (unless it is already a liked game), then your games to jump into. */
function CurrentGame({
  tab,
  like,
  reload,
  onRemoved,
}: {
  tab: CurrentTab;
  like: LikeRecord | null;
  reload: () => void;
  onRemoved: (r: Removed) => void;
}) {
  const [adding, setAdding] = useState(false);
  if (tab.status === "unavailable") return <Shelf />;
  // A liked game needs no row: the toolbar button's colour already says so.
  // It comes back only when the site permission was taken away, to offer "Allow".
  const showRow = !like || (tab.canTrack && !like.trackingEnabled);
  return (
    <>
      {showRow ? (
        <PageRow tab={tab} like={like} reload={reload} onRemoved={onRemoved} onAdd={() => setAdding(true)} />
      ) : null}
      <Shelf />
      <Presence show={adding && !like}>
        {(leaving) => (
          <AddDialog
            tab={tab}
            leaving={leaving}
            onClose={() => setAdding(false)}
            onAdded={() => {
              setAdding(false);
              reload();
            }}
          />
        )}
      </Presence>
    </>
  );
}

function PageRow({
  tab,
  like,
  reload,
  onRemoved,
  onAdd,
}: {
  tab: Ready;
  like: LikeRecord | null;
  reload: () => void;
  onRemoved: (r: Removed) => void;
  onAdd: () => void;
}) {
  const [iconBroken, setIconBroken] = useState(false);
  const removeAction = useAction();
  const allowAction = useAction();
  const [confirm, confirmNode] = useConfirm();
  const iconUrl = like?.iconUrl ?? tab.iconUrl;
  // Only for a game whose site permission was taken away after it was added.
  const needsPermission = like != null && tab.canTrack && !like.trackingEnabled;
  return (
    <div className="mx-4 shrink-0 rounded-card bg-surface">
      <div className="flex h-16 items-center gap-3 pr-2.5 pl-3.5">
        {iconUrl && !iconBroken ? (
          <img src={iconUrl} alt="" onError={() => setIconBroken(true)} className="size-8 shrink-0 rounded-[8px]" />
        ) : (
          <div className="size-8 shrink-0 rounded-[8px] bg-field" />
        )}
        <div className="min-w-0 grow">
          <div className="truncate text-[15px] font-semibold" title={like?.title ?? tab.title}>
            {like?.title ?? tab.title}
          </div>
          <div className="truncate text-[13px] text-muted">{hostOf(tab.likeUrl)}</div>
        </div>
        {needsPermission ? (
          <Button
            className="h-10 px-3.5"
            disabled={allowAction.pending}
            onClick={() => {
              // Gesture-bound: must run before any await.
              void allowAction.run(requestTrackingPermission(like), "Couldn't turn it on.");
            }}
          >
            Allow
          </Button>
        ) : null}
        {like ? (
          <IconButton
            aria-label="Added. Remove from your games"
            disabled={removeAction.pending}
            onClick={() =>
              confirm({
                title: `Remove ${like.title}?`,
                body: "It leaves your games and its play time goes with it.",
                action: "Remove",
                run: () => {
                  void removeAction.run(unlike(like.id), "Couldn't remove it.").then((r) => {
                    if (!r) return;
                    reload();
                    onRemoved(r);
                  });
                },
              })
            }
            className="pop size-10 bg-amber-soft text-amber"
          >
            <Heart filled size={18} />
          </IconButton>
        ) : (
          <Button variant="amber" className="h-10 gap-1.5 px-3.5" onClick={onAdd}>
            <Plus size={17} />
            Add as game
          </Button>
        )}
      </div>
      <ErrorLine className="pb-3">{removeAction.error ?? allowAction.error}</ErrorLine>
      {confirmNode}
    </div>
  );
}

/**
 * Jamful's own confirmation before the browser's permission prompt. Adding is
 * all or nothing: the game is saved only if the site permission is granted.
 */
function AddDialog({
  tab,
  leaving,
  onClose,
  onAdded,
}: {
  tab: Ready;
  leaving: boolean;
  onClose: () => void;
  onAdded: () => void;
}) {
  const add = useAction();
  const [denied, setDenied] = useState(false);
  // Only promise a browser prompt when one will really appear.
  const asks = tab.willPrompt;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div data-leaving={leaving} className="scrim absolute inset-0 z-40 flex items-end bg-black/70" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Add ${tab.title} as a game`}
        onClick={(e) => e.stopPropagation()}
        className="sheet w-full rounded-t-[24px] border-t border-line bg-raised px-5 pt-5 pb-5"
      >
        <Cover coverId={null} iconUrl={tab.iconUrl} title={tab.title} seed={tab.likeUrl} iconSize={44} className="h-[104px] rounded-card">
          <NameBox className="bottom-2.5 left-2.5 max-w-[calc(100%-20px)] px-2.5 py-1 text-sm">{tab.title}</NameBox>
        </Cover>
        <h2 className="mt-4 font-display text-xl leading-tight font-bold">Add to your Liked Games list?</h2>
        <ErrorLine className="px-0 pt-2.5">{denied ? "Not added. Jamful needs that permission." : add.error}</ErrorLine>
        <div className="mt-4 flex gap-2">
          <Button className="grow" onClick={onClose}>
            Cancel
          </Button>
          <Button
            variant="amber"
            className="grow-[2] gap-1.5 text-[15px]"
            disabled={add.pending}
            onClick={() => {
              setDenied(false);
              // Gesture-bound: asks the browser before any await.
              void add.run(addCurrentTabAsGame(tab), "Couldn't add it.").then((r) => {
                if (!r) return;
                if (r.added) onAdded();
                else setDenied(true);
              });
            }}
          >
            <Plus size={18} />
            Add
          </Button>
        </div>
        {asks ? (
          <p className="mt-3.5 text-center text-[13px] leading-snug text-muted">
            Jamful will request permission to read {hostOf(tab.likeUrl)}.
          </p>
        ) : null}
      </div>
    </div>
  );
}

/** Your most recently played games, one click to launch. With none yet, a way into Discover. */
function Shelf() {
  const likes = useLikes();
  const at = (l: LikeRecord) => Math.max(l.lastPlayedAt ?? 0, l.likedAt);

  if (likes.length === 0) {
    return (
      <div className="flex min-h-[120px] shrink-0 flex-col items-center justify-center gap-1 px-4 pt-3 text-center">
        <div className="text-[15px] font-semibold">No liked games</div>
        <p className="text-[13px] text-muted">Start with our curated games!</p>
        <Button className="mt-2.5 h-10" onClick={() => void openLibrary("curated")}>
          Discover games
        </Button>
      </div>
    );
  }

  const items = [...likes].sort((a, b) => at(b) - at(a)).slice(0, 6);

  return (
    <div className="min-h-[120px] shrink-0 px-4 pt-4 first:pt-1">
      <SectionLabel className="pb-2">Recently played</SectionLabel>
      <div className="grid grid-cols-3 gap-2.5">
        {items.map((g) => (
          <a
            key={g.id}
            href={g.url}
            aria-label={`Play ${g.title}`}
            title={g.title}
            onClick={(e) => {
              e.preventDefault();
              void openGame(g.url);
            }}
            className="group block min-w-0 rounded-item"
          >
            <Cover
              coverId={g.coverId}
              iconUrl={g.iconUrl}
              title={g.title}
              seed={g.url}
              iconSize={26}
              className="aspect-[16/10] rounded-item transition-[filter] group-hover:brightness-125"
            >
              <NameBox className="bottom-1 left-1 max-w-[calc(100%-8px)] rounded-[6px] px-1.5 py-0.5 text-[11px]">
                {g.title}
              </NameBox>
            </Cover>
          </a>
        ))}
      </div>
    </div>
  );
}

function FriendsSection({ pending, onFriends }: { pending: number; onFriends: () => void }) {
  const account = useAccount();
  const { rows, loaded } = useFriendsWithPresence();
  const startAction = useAction();
  const active = account.status === "active";

  if (active && !loaded) return null;

  if (!active || rows.length === 0) {
    return (
      <div className="shrink-0 px-4 pt-5">
        <SectionLabel className="pb-2">Friends</SectionLabel>
        <div className="flex flex-col items-center gap-1 rounded-card bg-surface px-4 py-5 text-center">
          <div className="text-[15px] font-semibold">No friends added</div>
          <p className="text-[13px] text-muted">See what they're playing.</p>
          <Button
            variant="amber"
            className="mt-3 h-10"
            disabled={startAction.pending}
            onClick={() => {
              if (active) return onFriends();
              // Gesture-bound: startSocial asks for permission before any await.
              void startAction.run(startSocial(), "Couldn't start.").then((me) => {
                if (me) onFriends();
              });
            }}
          >
            <PersonPlus size={18} />
            Add friends
            <PendingBadge n={pending} />
          </Button>
        </div>
        <ErrorLine className="pt-2">{startAction.error}</ErrorLine>
      </div>
    );
  }

  return (
    <>
      <div className="flex shrink-0 items-center py-0.5 pr-2.5 pl-[18px]">
        <SectionLabel className="grow">Friends</SectionLabel>
        <button
          type="button"
          aria-label={pending > 0 ? `Add friends, ${pending} waiting` : "Add friends"}
          onClick={onFriends}
          className="flex h-11 items-center gap-1.5 rounded-full pr-2 pl-3 text-ink"
        >
          <PendingBadge n={pending} />
          <PersonPlus />
        </button>
      </div>
      <div className="shrink-0 px-2 pb-2">
        {rows.map(({ friend, playing }) =>
          playing ? (
            <div key={friend.id} className="flex items-center gap-3 px-2.5 py-[5px]">
              <Avatar name={friend.username} status="live" />
              <div className="min-w-0 grow">
                <div className="truncate text-[15px] font-semibold">{friend.username}</div>
                <div className="truncate text-[13px] text-muted">{playing.game.name}</div>
              </div>
              <Button className="gap-[7px] px-4 text-sm" onClick={() => void openUrl(playUrlForEntry(playing))}>
                <PlayIcon />
                Play
              </Button>
            </div>
          ) : (
            <div key={friend.id} className="flex items-center gap-3 px-2.5 py-[5px]">
              <Avatar name={friend.username} muted />
              <div className="flex h-11 min-w-0 grow items-center truncate text-[15px] font-medium text-muted">
                {friend.username}
              </div>
            </div>
          ),
        )}
      </div>
    </>
  );
}

export function PendingBadge({ n }: { n: number }) {
  if (n <= 0) return null;
  return (
    <span
      aria-hidden="true"
      className="flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-amber px-1 text-[11px] font-bold text-amber-ink"
    >
      {n}
    </span>
  );
}
