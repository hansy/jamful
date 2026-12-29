import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { matchLike } from "@jamful/extension-core";
import { getDiscover, likeGame, openGame, openProfile, openSignUp, unlike } from "../../lib/client";
import { useAccount, useFeed, useLikes, useStoreLoaded } from "../../lib/hooks";
import { accountStore, likesStore } from "../../lib/stores";
import { errorCodeOf, userFriendlyError } from "../../lib/user-facing-errors";
import { showFailure } from "../popup/work";
import { Button, Logo, toast } from "../ui";
import { Empty, NoMatches } from "./empty";
import { hasFocusInTile, useFocusRequest } from "./focus";
import { Grid } from "./grid";
import { DiscoverTile, type DiscoverActions, type DiscoverGame } from "./tile";
import { Genres, genresOf, Toolbar, type GamesTab } from "./toolbar";

type Sort = "newest" | "title";
const SORTS: { value: Sort; label: string }[] = [
  { value: "newest", label: "Newest" },
  { value: "title", label: "Name" },
];

const failed = (error: unknown) => toast(userFriendlyError(error, "Something went wrong. Try again."));
const genresFor = (game: DiscoverGame) => game.genres;
const keyOf = (game: DiscoverGame) => game.url;
/** New games come once a day, so coming back to the page asks again only after this long. */
const STALE_MS = 10 * 60_000;
const OFFLINE = new Set(["network_error", "timeout"]);
const byName = new Intl.Collator(undefined, { sensitivity: "base" });

/**
 * The server's list. Read again when the page is looked at after a while or the network comes back; a failed read
 * keeps what was there.
 */
function useDiscover(active: boolean) {
  const [state, setState] = useState<{ games: DiscoverGame[] | null; error: string | null }>({
    games: null,
    error: null,
  });
  // `error` is the code of the last read that failed.
  const turn = useRef(0);
  const readAt = useRef(0);
  const load = useCallback(() => {
    const mine = ++turn.current;
    void getDiscover()
      .then((r) => {
        if (mine !== turn.current) return;
        readAt.current = Date.now();
        setState({ games: r.games, error: null });
      })
      .catch((error) => {
        if (mine !== turn.current) return;
        setState((was) => ({ ...was, error: errorCodeOf(error) }));
      });
  }, []);

  useEffect(() => {
    if (!active) {
      turn.current++;
      setState({ games: null, error: null });
      return;
    }
    load();
    const looked = () => document.visibilityState === "visible" && Date.now() - readAt.current > STALE_MS && load();
    document.addEventListener("visibilitychange", looked);
    window.addEventListener("online", load);
    return () => {
      document.removeEventListener("visibilitychange", looked);
      window.removeEventListener("online", load);
    };
  }, [active, load]);
  return { ...state, load };
}

export function Discover({ tab, onTab, hidden }: { tab: GamesTab; onTab: (tab: GamesTab) => void; hidden: boolean }) {
  const account = useAccount();
  const known = useStoreLoaded(accountStore);
  const signedIn = account.status === "active";
  const likes = useLikes();
  const likesRead = useStoreLoaded(likesStore);
  const { feed } = useFeed();
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<Sort>("newest");
  const [genre, setGenre] = useState<string | null>(null);
  const [focus, setFocus] = useFocusRequest();
  const { games, error, load } = useDiscover(signedIn && !hidden);

  // What was just saved leaves at once, and comes back on Undo.
  const listed = useMemo(() => {
    const saved = new Set(likes.map((l) => l.url));
    return (games ?? []).filter((g) => !saved.has(g.url));
  }, [games, likes]);
  const genres = useMemo(() => genresOf(listed, genresFor), [listed]);
  const visible = useMemo(() => {
    const words = query.trim().toLocaleLowerCase();
    const found = listed.filter(
      (g) =>
        (!words || `${g.title}\n${g.url}`.toLocaleLowerCase().includes(words)) && (!genre || g.genres.includes(genre)),
    );
    return found.sort(sort === "title" ? (a, b) => byName.compare(a.title, b.title) : (a, b) => b.curated_at - a.curated_at);
  }, [listed, query, genre, sort]);

  const playing = useMemo(() => {
    const map = new Map<string, string>();
    for (const entry of feed?.entries ?? []) {
      const game = matchLike(entry.game.url, games ?? []);
      if (game) map.set(game.url, `${map.get(game.url) ?? ""} ${entry.friend.id}`);
    }
    return map;
  }, [feed, games]);

  const latest = useRef({ visible, saving: new Set<string>() });
  latest.current.visible = visible;

  const actions = useMemo<DiscoverActions>(() => {
    const actions: DiscoverActions = {
      play: (game) => void openGame(game.url, game.title).catch(failed),
      profile: (username) => void openProfile(username),
      save: (game) => {
        const { saving, visible } = latest.current;
        if (saving.has(game.url)) return;
        saving.add(game.url);
        const at = visible.findIndex((g) => g.url === game.url);
        const next = hasFocusInTile() ? (visible[at + 1] ?? visible[at - 1])?.url : undefined;
        void likeGame(game)
          .then((like) => {
            if (next) setFocus({ key: next, act: "save" });
            toast("Saved to private list.", {
              label: "Undo",
              run: () => void unlike(like.id).then(load).catch(failed),
            });
            // The next one in.
            load();
          })
          .catch((e) => showFailure(e, "Couldn't save.", () => actions.save(game)))
          .finally(() => saving.delete(game.url));
      },
    };
    return actions;
  }, [load, setFocus]);

  if (hidden) return null;

  const loading = !known || !likesRead || (signedIn && !games && !error);
  return (
    <>
      <Toolbar tab={tab} onTab={onTab} query={query} onQuery={setQuery} sort={sort} sorts={SORTS} onSort={setSort} />
      {loading ? null : listed.length === 0 ? (
        <Empty
          icon={<Logo size={64} />}
          title={!games && error && OFFLINE.has(error) ? "No connection" : "No games yet"}
        >
          {signedIn ? null : (
            <Button variant="amber" size="lg" onClick={() => void openSignUp().catch(failed)}>
              Sign up
            </Button>
          )}
        </Empty>
      ) : (
        <>
          <Genres genres={genres} value={genre} onChange={setGenre} />
          {visible.length === 0 ? <NoMatches /> : null}
          <Grid items={visible} keyOf={keyOf} min={200} narrowMin={150} ratio={10 / 16} label="Discover" keep={focus?.key}>
            {(game) => <DiscoverTile game={game} playing={playing.get(game.url) ?? ""} actions={actions} />}
          </Grid>
        </>
      )}
    </>
  );
}
