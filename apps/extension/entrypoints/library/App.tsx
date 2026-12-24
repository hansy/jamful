/** Your shelf: the games you liked, as a wall of covers. */
import { useEffect, useMemo, useRef, useState } from "react";
import { matchLike, sortLikes, type LikeRecord, type LikeSortKey } from "@jamful/extension-core";
import { openAvatar, goNext, refreshMe, refreshSocial, restoreLike } from "../../lib/client";
import { useAccount, useFeed, useLikes, useStoreLoaded } from "../../lib/hooks";
import { likesStore } from "../../lib/stores";
import { userFriendlyError } from "../../lib/user-facing-errors";
import { Character } from "../../components/character";
import { Tile, type Removed } from "./tile";

type Sort = "recent" | "most_played" | "title";
const SORT_KEY = "jamful:library-sort";
const SORTS: { id: Sort; label: string }[] = [
  { id: "recent", label: "Recent" },
  { id: "most_played", label: "Most played" },
  { id: "title", label: "A to Z" },
];
const UNDO_MS = 8000;
const ERROR_MS = 4000;

function readSort(): Sort {
  try {
    const v = localStorage.getItem(SORT_KEY);
    return SORTS.some((s) => s.id === v) ? (v as Sort) : "recent";
  } catch {
    return "recent";
  }
}

/** Pinned games first, whatever the order. */
function sortGames(likes: LikeRecord[], sort: Sort): LikeRecord[] {
  if (sort !== "recent") return sortLikes(likes, sort satisfies LikeSortKey);
  const at = (l: LikeRecord) => Math.max(l.lastPlayedAt ?? 0, l.likedAt);
  return [...likes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || at(b) - at(a));
}

function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

export default function App() {
  const likes = useLikes();
  const loaded = useStoreLoaded(likesStore);
  const account = useAccount();
  const feed = useFeed();
  const signedIn = account.status === "active";
  const verified = signedIn && account.me != null && (account.me.verified.email || account.me.can_customize_username);
  const [sort, setSort] = useState<Sort>(readSort);
  const [query, setQuery] = useState("");
  const [removed, setRemoved] = useState<Removed[]>([]);
  const [error, setError] = useState<string | null>(null);
  const timer = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (!signedIn) return;
    void refreshMe().catch(() => undefined);
    void refreshSocial().catch(() => undefined);
  }, [signedIn]);
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!error) return;
    const t = window.setTimeout(() => setError(null), ERROR_MS);
    return () => window.clearTimeout(t);
  }, [error]);

  const friendFor = useMemo(() => {
    const map = new Map<string, NonNullable<typeof feed.feed>["entries"][number]["friend"]>();
    for (const entry of signedIn ? (feed.feed?.entries ?? []) : []) {
      const like = matchLike(entry.game.url, likes);
      if (like && !map.has(like.id)) map.set(like.id, entry.friend);
    }
    return map;
  }, [signedIn, feed.feed, likes]);

  const q = query.trim().toLowerCase();
  const visible = useMemo(() => {
    const found = q
      ? likes.filter((l) => l.title.toLowerCase().includes(q) || hostOf(l.url).toLowerCase().includes(q))
      : likes;
    return sortGames(found, sort);
  }, [likes, q, sort]);

  const report = (action: Promise<unknown>) =>
    void action.catch((e: unknown) => setError(userFriendlyError(e, "Couldn't do that. Try again.")));

  const offerUndo = (r: Removed) => {
    setRemoved((list) => [...list, r]);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setRemoved([]), UNDO_MS);
  };

  return (
    <main className="mx-auto flex min-h-screen max-w-[1160px] flex-col gap-8 px-5 pt-6 pb-24" data-testid="library-root">
      <header className="flex flex-wrap items-center gap-3">
        <button type="button" onClick={openAvatar} aria-label="Edit avatar" title="Edit avatar"><Character me /></button>
        <h1 className="mr-auto text-2xl font-bold">Your shelf</h1>
        {likes.length > 0 ? (
          <>
            <input
              type="search"
              className="field max-w-64"
              aria-label="Search"
              placeholder="Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            <select
              className="field sort"
              aria-label="Sort"
              value={sort}
              onChange={(e) => {
                const next = e.target.value as Sort;
                setSort(next);
                try {
                  localStorage.setItem(SORT_KEY, next);
                } catch {
                  /* sort just won't persist */
                }
              }}
            >
              {SORTS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </>
        ) : null}
      </header>

      {loaded && likes.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-10">
          <span className="scale-[2.5]">
            <Character me />
          </span>
          <button type="button" className="btn solid w-56 min-h-14 text-lg" onClick={() => report(goNext(null))}>
            Next
          </button>
        </div>
      ) : visible.length === 0 && q ? (
        <p className="text-center text-mid">No matches</p>
      ) : (
        <ul className="shelf">
          {visible.map((like) => (
            <Tile
              key={like.id}
              like={like}
              friend={friendFor.get(like.id) ?? null}
              signedIn={signedIn}
              canSendFeedback={verified}
              onRemoved={offerUndo}
              onError={report}
            />
          ))}
        </ul>
      )}

      {removed.length > 0 ? (
        <div role="status" className="toast">
          Removed
          <button
            type="button"
            className="min-h-11 rounded-full bg-paper px-5 text-ink"
            onClick={() => {
              const batch = removed;
              setRemoved([]);
              window.clearTimeout(timer.current);
              // Each asks for its site permission before any await.
              for (const r of batch) report(restoreLike(r));
            }}
          >
            Undo
          </button>
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="toast py-3 pr-4">
          {error}
        </p>
      ) : null}
    </main>
  );
}
