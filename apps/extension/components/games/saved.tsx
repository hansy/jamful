import { useCallback, useDeferredValue, useMemo, useRef, useState } from "react";
import { matchLike, sortLikes, type LikeRecord } from "@jamful/extension-core";
import type { UserPreview } from "@jamful/shared";
import { curate, goRandom, openGame, openProfile, openSignUp, restoreLike, unlike, updateLike } from "../../lib/client";
import { useAccount, useFeed, useLikes, useStoreLoaded } from "../../lib/hooks";
import { likesStore } from "../../lib/stores";
import { userFriendlyError } from "../../lib/user-facing-errors";
import { showFailure } from "../popup/work";
import { Dice, KeyButton, Logo, Star, Switch, toast } from "../ui";
import { Empty, NoMatches } from "./empty";
import { hasFocusInTile, useFocusRequest } from "./focus";
import { Grid } from "./grid";
import { SavedTile, type SavedActions } from "./tile";
import { Genres, genresOf, Toolbar, type GamesTab } from "./toolbar";

type Sort = "recent" | "most_played" | "title";
const SORTS: { value: Sort; label: string }[] = [
  { value: "recent", label: "Recent" },
  { value: "most_played", label: "Most played" },
  { value: "title", label: "Name" },
];
const SORT_KEY = "jamful:library-sort";

function storedSort(): Sort {
  const value = localStorage.getItem(SORT_KEY);
  return SORTS.find((s) => s.value === value)?.value ?? "recent";
}

/** Pinned games always come first. */
function sortGames(likes: LikeRecord[], sort: Sort): LikeRecord[] {
  if (sort !== "recent") return sortLikes(likes, sort);
  const at = (l: LikeRecord) => Math.max(l.lastPlayedAt ?? 0, l.likedAt);
  return [...likes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || at(b) - at(a));
}

/** Worked out once per game: rows stay the same objects until they change. */
const facts = new WeakMap<LikeRecord, { words: string; genres: readonly string[] }>();
function factsOf(like: LikeRecord) {
  let found = facts.get(like);
  if (!found) {
    const host = URL.canParse(like.url) ? new URL(like.url).hostname.replace(/^www\./, "") : like.url;
    found = { words: `${like.title}\n${host}`.toLocaleLowerCase(), genres: like.genres };
    facts.set(like, found);
  }
  return found;
}
const genresFor = (like: LikeRecord) => factsOf(like).genres;

const failed = (error: unknown) => toast(userFriendlyError(error, "Something went wrong. Try again."));

export function Saved({
  tab,
  onTab,
  hidden,
  account: fromAccount,
}: {
  tab: GamesTab;
  onTab: (tab: GamesTab) => void;
  hidden: boolean;
  /** How reading the account's games went. Null without an account. */
  account: "waiting" | "read" | "failed" | null;
}) {
  const likes = useLikes();
  const loaded = useStoreLoaded(likesStore);
  const account = useAccount();
  const { feed } = useFeed();
  const signedIn = account.status === "active";
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState(storedSort);
  const [genre, setGenre] = useState<string | null>(null);
  const [onlyCurated, setOnlyCurated] = useState(false);
  // Stars pressed and not yet answered by the server, shown as pressed.
  const [starring, setStarring] = useState<Record<string, boolean>>({});
  const [focus, setFocus] = useFocusRequest();

  const curated = useCallback(
    (like: LikeRecord) => starring[like.id] ?? (signedIn && like.curatedAt != null),
    [starring, signedIn],
  );
  const listed = useMemo(() => (onlyCurated ? likes.filter(curated) : likes), [likes, onlyCurated, curated]);
  const genres = useMemo(() => genresOf(listed, genresFor), [listed]);
  // Typing stays quick: the grid catches up.
  const words = useDeferredValue(query.trim().toLocaleLowerCase());
  const sorted = useMemo(() => sortGames(listed, sort), [listed, sort]);
  const visible = useMemo(
    () =>
      sorted.filter(
        (like) => (!words || factsOf(like).words.includes(words)) && (!genre || factsOf(like).genres.includes(genre)),
      ),
    [sorted, words, genre],
  );
  const pinned = useMemo(() => visible.filter((l) => l.pinned), [visible]);
  const others = useMemo(() => visible.filter((l) => !l.pinned), [visible]);

  const friendsOn = useMemo(() => {
    const map = new Map<string, UserPreview[]>();
    for (const entry of signedIn ? (feed?.entries ?? []) : []) {
      const like = matchLike(entry.game.url, likes);
      if (!like) continue;
      const there = map.get(like.id);
      if (there) there.push(entry.friend);
      else map.set(like.id, [entry.friend]);
    }
    return map;
  }, [signedIn, feed, likes]);

  // The tiles get the same actions every render, so only changed tiles redraw.
  const latest = useRef({ visible, signedIn, starring, username: null as string | null, curated });
  latest.current = {
    visible,
    signedIn,
    starring,
    username: account.me?.username ?? null,
    curated,
  };

  const actions = useMemo<SavedActions>(() => {
    const setStar = (like: LikeRecord, on: boolean, since?: number | null) => {
      setStarring((all) => ({ ...all, [like.id]: on }));
      return curate(like.id, on, since)
        .then(() => {
          const { username } = latest.current;
          if (on) {
            toast(
              "Curated to your public page.",
              username ? { label: "View", run: () => void openProfile(username) } : undefined,
            );
          } else toast("Removed from your public page.", { label: "Undo", run: () => void setStar(like, true, like.curatedAt) });
        })
        .catch((e) => showFailure(e, on ? "Couldn't curate." : "Couldn't remove.", () => void setStar(like, on, since)))
        .finally(() =>
          setStarring((all) => {
            const { [like.id]: _, ...rest } = all;
            return rest;
          }),
        );
    };
    /** The tile that will take this one's place. */
    const neighbour = (id: string) => {
      const list = latest.current.visible;
      const at = list.findIndex((l) => l.id === id);
      return (list[at + 1] ?? list[at - 1])?.id;
    };
    const actions: SavedActions = {
      play: (like) => void openGame(like.url, like.title).catch(failed),
      profile: (username) => void openProfile(username),
      star: (like) => {
        if (!latest.current.signedIn) return void openSignUp();
        if (like.id in latest.current.starring) return;
        void setStar(like, !latest.current.curated(like));
      },
      pin: (like) => {
        const refocus = hasFocusInTile();
        void updateLike(like.id, { pinned: !like.pinned })
          .then(() => refocus && setFocus({ key: like.id, act: "pin" }))
          .catch(failed);
      },
      remove: (like) => {
        const refocus = hasFocusInTile();
        const next = refocus ? neighbour(like.id) : undefined;
        void unlike(like.id)
          .then((removed) => {
            if (!removed) return;
            if (next) setFocus({ key: next, act: "remove" });
            toast("Removed from private list.", {
              label: "Undo",
              run: () =>
                void restoreLike(removed)
                  .then((back) => refocus && setFocus({ key: back.id, act: "remove" }))
                  .catch(failed),
            });
          })
          .catch((e) => showFailure(e, "Couldn't remove.", () => actions.remove(like)));
      },
    };
    return actions;
  }, [setFocus]);

  // Kept mounted while Discover shows, so the search and filters are still there.
  if (hidden) return null;

  const tile = (like: LikeRecord) => (
    <SavedTile like={like} curated={curated(like)} large={like.pinned} friends={friendsOn.get(like.id)} actions={actions} />
  );
  const keyOf = (like: LikeRecord) => like.id;

  return (
    <>
      <Toolbar
        tab={tab}
        onTab={onTab}
        query={query}
        onQuery={setQuery}
        sort={sort}
        sorts={SORTS}
        onSort={(next) => {
          setSort(next);
          localStorage.setItem(SORT_KEY, next);
        }}
      >
        <label className="flex h-11 cursor-pointer items-center gap-2.5 px-1.5 text-[15px] font-semibold max-[479px]:order-last">
          <Star filled size={15} className="text-muted" />
          Curated
          <Switch label="Curated" checked={onlyCurated} onChange={setOnlyCurated} />
        </label>
      </Toolbar>

      {!loaded || (likes.length === 0 && fromAccount === "waiting") ? null : likes.length === 0 && fromAccount === "failed" ? (
        <Empty icon={<Logo size={64} />} title="No connection" />
      ) : likes.length === 0 ? (
        <Empty icon={<Logo size={64} />} title="No saved games" text="Games you save go here. These are private to you.">
          <KeyButton onClick={() => void goRandom().catch(failed)}>
            <Dice />
            Random game
          </KeyButton>
        </Empty>
      ) : listed.length === 0 ? (
        <Empty
          className="pt-[90px]"
          title="Nothing curated yet"
          text="Games you curate show up on your public page."
          icon={
            <span className="flex size-16 items-center justify-center rounded-full bg-surface text-muted">
              <Star size={28} />
            </span>
          }
        />
      ) : (
        <>
          <Genres genres={genres} value={genre} onChange={setGenre} />
          {visible.length === 0 ? <NoMatches /> : null}
          {pinned.length ? (
            // One or two pinned games stay a modest size; more fill the rows.
            <div style={{ maxWidth: pinned.length === 1 ? 560 : pinned.length === 2 ? 1000 : undefined }}>
              <Grid items={pinned} keyOf={keyOf} min={320} ratio={9 / 16} label="Pinned" keep={focus?.key}>
                {tile}
              </Grid>
            </div>
          ) : null}
          {others.length ? (
            <Grid items={others} keyOf={keyOf} min={200} narrowMin={150} ratio={10 / 16} label="Saved games" keep={focus?.key}>
              {tile}
            </Grid>
          ) : null}
        </>
      )}
    </>
  );
}
