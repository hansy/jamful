/**
 * Jamful's home page: your liked games as a wall of covers, and a Discover tab
 * of games to try. One click on a cover launches the game; the "..." button on
 * a liked cover holds the rest.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { matchLike, normalizeRegistryUrl, sortLikes, type LikeRecord } from "@jamful/extension-core";
import { CURATED_PAGE_SIZE } from "@jamful/shared";
import { fetchCuratedGames, openGame, refreshSocial, restoreLike } from "../../lib/client";
import { curatedCoverUrl, curatedGames, curatedGenres, type RegistryGame } from "../../lib/bundled-games";
import { useAccount, useFeed, useLikes, useStoreLoaded } from "../../lib/hooks";
import { likesStore } from "../../lib/stores";
import { Cover } from "../../components/cover";
import { hostOf } from "../../components/format";
import { Hint } from "../../components/hint";
import { Presence } from "../../components/presence";
import { VerifyDialog } from "../../components/verify-dialog";
import { Check, ChevronDown, Heart, Logo, People, SearchIcon } from "../../components/icons";
import { Button, NameBox } from "../../components/ui";
import { cn } from "../../lib/utils";
import { MENU, MENU_ITEM, Tile, type Removed } from "./tile";

type Tab = "liked" | "curated";
const TABS: { id: Tab; label: string }[] = [
  { id: "liked", label: "Liked" },
  { id: "curated", label: "Discover" },
];

type Sort = "recent" | "most_played" | "title";
const SORT_KEY = "jamful:library-sort";
const SORTS: { id: Sort; label: string }[] = [
  { id: "recent", label: "Recent" },
  { id: "most_played", label: "Most played" },
  { id: "title", label: "A to Z" },
];
type Players = "any" | "solo" | "multi";
const PLAYERS: { id: Players; label: string }[] = [
  { id: "any", label: "Any players" },
  { id: "solo", label: "Single player" },
  { id: "multi", label: "Multiplayer" },
];
const UNDO_MS = 8000;

function readSort(): Sort {
  try {
    const v = localStorage.getItem(SORT_KEY);
    return SORTS.some((s) => s.id === v) ? (v as Sort) : "recent";
  } catch {
    return "recent";
  }
}

function sortGames(likes: LikeRecord[], sort: Sort): LikeRecord[] {
  if (sort === "recent") {
    const at = (l: LikeRecord) => Math.max(l.lastPlayedAt ?? 0, l.likedAt);
    return [...likes].sort((a, b) => Number(b.pinned) - Number(a.pinned) || at(b) - at(a));
  }
  return sortLikes(likes, sort === "most_played" ? "most_played" : "title");
}

const GRID = "grid gap-x-5 gap-y-6 [grid-template-columns:repeat(auto-fill,minmax(min(200px,100%),1fr))]";

export default function App() {
  const likes = useLikes();
  const loaded = useStoreLoaded(likesStore);
  const account = useAccount();
  const feed = useFeed();
  const [tab, setTab] = useState<Tab>(() => (location.hash === "#curated" ? "curated" : "liked"));
  const [genre, setGenre] = useState<string | null>(null);
  const [players, setPlayers] = useState<Players>("any");
  const [sort, setSort] = useState<Sort>(readSort);
  const [query, setQuery] = useState("");
  const [removed, setRemoved] = useState<Removed[]>([]);
  const timer = useRef<number | undefined>(undefined);
  const active = account.status === "active";
  // Feedback needs a verified email or X. `verifyFor` is the game waiting on that; `composeFor` opens its note after.
  const verified = account.status === "active" && account.me?.can_customize_username === true;
  const [verifyFor, setVerifyFor] = useState<string | null>(null);
  const [composeFor, setComposeFor] = useState<string | null>(null);

  useEffect(() => {
    if (active) void refreshSocial();
  }, [active]);
  useEffect(() => () => window.clearTimeout(timer.current), []);

  const friendFor = useMemo(() => {
    const map = new Map<string, NonNullable<typeof feed.feed>["entries"][number]["friend"]>();
    for (const entry of active ? (feed.feed?.entries ?? []) : []) {
      const like = matchLike(entry.game.url, likes);
      if (like && !map.has(like.id)) map.set(like.id, entry.friend);
    }
    return map;
  }, [active, feed.feed, likes]);

  const q = query.trim().toLowerCase();
  const visible = useMemo(() => {
    const filtered = q
      ? likes.filter((l) => l.title.toLowerCase().includes(q) || hostOf(l.url).toLowerCase().includes(q))
      : likes;
    return sortGames(filtered, sort);
  }, [likes, q, sort]);
  const pinned = visible.filter((l) => l.pinned);
  const rest = visible.filter((l) => !l.pinned);

  const curated = useCurated({ q, genre, players }, tab === "curated");
  /** Is this Discover game already one of yours? Matched on the game's own address. */
  const likedCurated = useMemo(() => {
    const urls = new Set(likes.map((l) => l.url));
    return (g: RegistryGame) => urls.has(normalizeRegistryUrl(g.url) ?? "");
  }, [likes]);

  const offerUndo = (r: Removed) => {
    setRemoved((prev) => [...prev, r]);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setRemoved([]), UNDO_MS);
  };

  const tile = (like: LikeRecord, large: boolean, index: number) => (
    <Tile
      key={like.id}
      index={index}
      like={like}
      large={large}
      friend={friendFor.get(like.id) ?? null}
      hasAccount={active}
      verified={verified}
      onNeedVerify={() => setVerifyFor(like.id)}
      composeNow={composeFor === like.id}
      onComposeOpened={() => setComposeFor(null)}
      onRemoved={offerUndo}
    />
  );

  return (
    <div className="min-h-screen bg-ground px-4 pt-7 pb-12 text-ink sm:px-8">
      <div className="mx-auto flex max-w-[1320px] flex-col gap-7">
        <div className="flex items-center gap-3">
          <Logo size={28} />
          <div className="font-display text-[22px] font-bold">Jamful</div>
        </div>

        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3">
          <h1 className="m-0 mr-1 font-display text-[30px] leading-none font-bold">Games</h1>
          <div role="tablist" aria-label="Games" className="relative grid h-11 grid-cols-2 items-center rounded-full bg-surface p-1">
            {/* The selected pill slides between the two tabs. */}
            <span
              aria-hidden="true"
              className={cn(
                "absolute top-1 bottom-1 left-1 w-[calc(50%-4px)] rounded-full bg-field transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)]",
                tab === "curated" && "translate-x-full",
              )}
            />
            {TABS.map((t) => (
              <button
                key={t.id}
                type="button"
                role="tab"
                aria-selected={tab === t.id}
                onClick={() => setTab(t.id)}
                className={cn(
                  "relative h-9 rounded-full px-4 text-[15px] font-semibold transition-colors duration-200",
                  tab === t.id ? "text-ink" : "text-muted hover:text-ink",
                )}
              >
                {t.label}
              </button>
            ))}
          </div>
          <div className="grow" />
          <label className="flex h-11 flex-[0_1_280px] items-center gap-2.5 rounded-full bg-surface px-3.5 text-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-amber">
            <SearchIcon />
            <input
              aria-label="Search games"
              placeholder="Search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              className="min-w-0 grow border-0 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted"
            />
          </label>
          {tab === "liked" ? (
            <Menu.Root modal={false}>
              <Menu.Trigger
                aria-label="Sort"
                className="flex h-11 w-[178px] items-center gap-2 rounded-full bg-surface pr-3 pl-4 text-[15px] text-ink data-[state=open]:bg-field"
              >
                <span className="grow truncate text-left">{SORTS.find((s) => s.id === sort)?.label}</span>
                <ChevronDown className="shrink-0 text-muted" />
              </Menu.Trigger>
              <Menu.Portal>
                <Menu.Content align="end" sideOffset={6} collisionPadding={8} className={cn(MENU, "min-w-[184px]")}>
                  <Menu.RadioGroup
                    value={sort}
                    onValueChange={(v) => {
                      const next = v as Sort;
                      setSort(next);
                      try {
                        localStorage.setItem(SORT_KEY, next);
                      } catch {
                        /* sort just won't persist */
                      }
                    }}
                  >
                    {SORTS.map((s) => (
                      <Menu.RadioItem key={s.id} value={s.id} className={MENU_ITEM}>
                        <span className="grow">{s.label}</span>
                        <Menu.ItemIndicator>
                          <Check className="text-amber" />
                        </Menu.ItemIndicator>
                      </Menu.RadioItem>
                    ))}
                  </Menu.RadioGroup>
                </Menu.Content>
              </Menu.Portal>
            </Menu.Root>
          ) : (
          <Menu.Root modal={false}>
            <Menu.Trigger
              aria-label="Players"
              className="flex h-11 w-[178px] items-center gap-2 rounded-full bg-surface pr-3 pl-4 text-[15px] text-ink data-[state=open]:bg-field"
            >
              <People size={16} className="text-muted" />
              <span className="grow truncate text-left">{PLAYERS.find((p) => p.id === players)?.label}</span>
              <ChevronDown className="text-muted" />
            </Menu.Trigger>
            <Menu.Portal>
              <Menu.Content align="end" sideOffset={6} collisionPadding={8} className={cn(MENU, "min-w-[184px]")}>
                <Menu.RadioGroup value={players} onValueChange={(v) => setPlayers(v as Players)}>
                  {PLAYERS.map((p) => (
                    <Menu.RadioItem key={p.id} value={p.id} className={MENU_ITEM}>
                      <span className="grow">{p.label}</span>
                      <Menu.ItemIndicator>
                        <Check className="text-amber" />
                      </Menu.ItemIndicator>
                    </Menu.RadioItem>
                  ))}
                </Menu.RadioGroup>
              </Menu.Content>
            </Menu.Portal>
          </Menu.Root>
          )}
        </div>

        <Presence show={removed.length > 0} ms={130}>
          {(leaving) => (
            <div
              data-leaving={leaving}
              className="toast fixed bottom-6 left-1/2 z-40 flex h-11 -translate-x-1/2 items-center rounded-full border border-line bg-raised pr-1 pl-4 text-sm font-semibold shadow-pop"
            >
              <span className="mr-3">Removed</span>
              <Button
                variant="ghost"
                className="h-9 text-amber"
                onClick={() => {
                  const batch = removed;
                  setRemoved([]);
                  window.clearTimeout(timer.current);
                  for (const r of batch) void restoreLike(r).catch(() => undefined);
                }}
              >
                Undo
              </Button>
            </div>
          )}
        </Presence>

        <Presence show={verifyFor != null}>
          {(leaving) => (
            <VerifyDialog
              title="Verify to send feedback"
              leaving={leaving}
              onClose={() => setVerifyFor(null)}
              onVerified={() => {
                setComposeFor(verifyFor);
                setVerifyFor(null);
              }}
            />
          )}
        </Presence>

        {tab === "liked" ? (
          <>
            {loaded && likes.length === 0 ? (
              <div className="fade-in flex flex-col items-center pt-24 text-center">
                <Hint side="top" delay={150} text="Open any web game, click Jamful in the toolbar, then Like.">
                  <div tabIndex={0} className="flex flex-col items-center rounded-card px-6 py-2">
                    <Logo size={64} />
                    <p className="m-0 mt-5 font-display text-[22px] font-bold">No liked games</p>
                    <p className="m-0 mt-1.5 text-[15px] text-muted">Start with our curated games!</p>
                  </div>
                </Hint>
                <Button variant="amber" className="mt-5" onClick={() => setTab("curated")}>
                  Discover games
                </Button>
              </div>
            ) : null}

            {loaded && likes.length > 0 && visible.length === 0 ? (
              <p className="m-0 pt-12 text-center text-[15px] text-muted">No matches</p>
            ) : null}

            {pinned.length > 0 ? (
              <div
                className="grid gap-5 [grid-template-columns:repeat(auto-fit,minmax(min(320px,100%),1fr))]"
                style={{ maxWidth: pinned.length === 1 ? 560 : pinned.length === 2 ? 1000 : undefined }}
              >
                {pinned.map((l, i) => tile(l, true, i))}
              </div>
            ) : null}

            {rest.length > 0 ? <div className={GRID}>{rest.map((l, i) => tile(l, false, pinned.length + i))}</div> : null}
          </>
        ) : (
          <>
            <div className="-mt-2 flex flex-wrap items-center gap-2">
              <Chip selected={genre === null} onClick={() => setGenre(null)}>
                All
              </Chip>
              {curated.genres.map((g) => (
                <Chip key={g} selected={genre === g} onClick={() => setGenre(genre === g ? null : g)}>
                  {g}
                </Chip>
              ))}
            </div>
            {curated.games.length === 0 ? (
              curated.loading ? null : <p className="m-0 pt-12 text-center text-[15px] text-muted">No matches</p>
            ) : (
              <div className={GRID}>
                {curated.games.map((g, i) => (
                  <CuratedTile key={g.url} game={g} liked={likedCurated(g)} index={i % CURATED_PAGE_SIZE} />
                ))}
              </div>
            )}
            {/* Reaching this loads the next page; new games are added below, so nothing above moves. */}
            {curated.hasMore ? <LoadMore onReach={curated.more} /> : null}
          </>
        )}
      </div>
    </div>
  );
}

type CuratedState = { games: RegistryGame[]; next: string | null; genres: string[]; loading: boolean };

/** Bundled copy of the list, filtered here. Used only when the server cannot be reached. */
function bundledCurated(q: string, genre: string | null, players: Players): RegistryGame[] {
  return curatedGames.filter(
    (g) =>
      (!genre || g.genres?.includes(genre)) &&
      (players === "any" || (players === "multi") === !!g.multiplayer) &&
      (!q || g.name.toLowerCase().includes(q) || hostOf(g.url).toLowerCase().includes(q)),
  );
}

/**
 * Curated games from the server, one page at a time. A change of search or
 * filter starts again from the first page; the games already shown stay up
 * until the new ones arrive.
 */
function useCurated(query: { q: string; genre: string | null; players: Players }, enabled: boolean) {
  const { q, genre, players } = query;
  const [state, setState] = useState<CuratedState>({ games: [], next: null, genres: curatedGenres, loading: true });
  const key = `${q}|${genre ?? ""}|${players}`;
  const liveKey = useRef(key);
  const busy = useRef(false);
  liveKey.current = key;

  useEffect(() => {
    if (!enabled) return;
    const ctrl = new AbortController();
    setState((s) => ({ ...s, loading: true }));
    // A short pause while typing, so each keystroke is not its own request.
    const t = window.setTimeout(
      () => {
        fetchCuratedGames({ q, genre, players }, ctrl.signal).then(
          (r) =>
            setState({
              games: r.games.map((g) => ({ ...g, icon_url: "", cover: g.cover ?? undefined })),
              next: r.next_cursor,
              genres: r.genres.length > 0 ? r.genres : curatedGenres,
              loading: false,
            }),
          () => {
            if (ctrl.signal.aborted) return;
            setState({ games: bundledCurated(q, genre, players), next: null, genres: curatedGenres, loading: false });
          },
        );
      },
      q ? 220 : 0,
    );
    return () => {
      window.clearTimeout(t);
      ctrl.abort();
    };
  }, [enabled, q, genre, players]);

  const more = useCallback(() => {
    if (!state.next || busy.current) return;
    busy.current = true;
    const asked = key;
    fetchCuratedGames({ q, genre, players, cursor: state.next })
      .then((r) => {
        if (liveKey.current !== asked) return;
        setState((s) => ({
          ...s,
          games: [...s.games, ...r.games.map((g) => ({ ...g, icon_url: "", cover: g.cover ?? undefined }))],
          next: r.next_cursor,
        }));
      })
      .catch(() => undefined)
      .finally(() => {
        busy.current = false;
      });
  }, [state.next, key, q, genre, players]);

  return { ...state, hasMore: state.next != null, more };
}

/** Invisible marker at the end of the grid; coming within a screen of it asks for the next page. */
function LoadMore({ onReach }: { onReach: () => void }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && onReach(), {
      rootMargin: "800px 0px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, [onReach]);
  return <div ref={ref} aria-hidden="true" className="h-10" />;
}

function Chip({ selected, onClick, children }: { selected: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      type="button"
      aria-pressed={selected}
      onClick={onClick}
      className={cn(
        "h-9 rounded-full px-3.5 text-sm font-medium transition-colors",
        selected ? "bg-ink text-ground" : "bg-surface text-ink-soft hover:bg-field",
      )}
    >
      {children}
    </button>
  );
}

function CuratedTile({ game, liked, index }: { game: RegistryGame; liked: boolean; index: number }) {
  return (
    <a
      href={game.url}
      aria-label={`Play ${game.name}`}
      onClick={(e) => {
        if (e.metaKey || e.ctrlKey || e.shiftKey) return;
        e.preventDefault();
        void openGame(game.url);
      }}
      title={game.name}
      style={{ "--i": index } as React.CSSProperties}
      className="tile-in group/tile flex flex-col gap-2"
    >
      <Cover
        coverId={null}
        imageUrl={curatedCoverUrl(game)}
        iconUrl={game.icon_url || null}
        title={game.name}
        seed={game.url}
        iconSize={48}
        className="aspect-[16/10] rounded-tile transition-[filter,transform] duration-200 group-hover/tile:scale-[1.015] group-hover/tile:brightness-110"
      >
        {liked ? (
          <div
            aria-label="In your liked games"
            className="absolute top-2 left-2 flex size-7 items-center justify-center rounded-full bg-ground text-amber"
          >
            <Heart filled size={15} />
          </div>
        ) : null}
        {game.multiplayer ? (
          <div
            aria-label="Multiplayer"
            className="absolute top-2 right-2 flex h-6 items-center gap-1 rounded-full bg-ground pr-2 pl-1.5 text-[11px] font-semibold text-ink"
          >
            <People size={13} />
            Multi
          </div>
        ) : null}
        <NameBox className="bottom-2 left-2 max-w-[calc(100%-16px)] px-2.5 py-1 text-sm">{game.name}</NameBox>
      </Cover>
      {game.genres?.length ? <div className="truncate text-[13px] text-muted">{game.genres.join(" · ")}</div> : null}
    </a>
  );
}
