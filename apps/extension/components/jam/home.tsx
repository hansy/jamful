import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { RoomPerson } from "@jamful/shared";
import { goNext, likeHere, unlike } from "../../lib/client";
import { useAccount, useFriends, useHere, useLikes, useMuted, useRoom } from "../../lib/hooks";
import type { Here } from "../../lib/messages";
import type { RoomState } from "../../lib/room";
import { userFriendlyError } from "../../lib/user-facing-errors";
import { Chat } from "./chat";
import { Composer } from "./composer";
import { flyToShelf } from "./fly-cover";
import { PersonSheet, type Person } from "./person-sheet";
import { calm, Stage } from "./stage";
import { TopBar, type Surface } from "./top-bar";
import { useTalk } from "./use-talk";

const ERROR_MS = 3000;
/** If the tab never reports a new game, the old crowd comes back. */
const HOP_GIVE_UP_MS = 2500;

/** The room kept from the last game is not this game's. */
function useFreshRoom<T extends RoomState>(url: string | null, room: T): T {
  const was = useRef({ url, stale: null as RoomState["people"] | null });
  if (was.current.url !== url) was.current = { url, stale: room.people };
  return room.ready && room.people === was.current.stale ? { ...room, ready: false, people: [], messages: [] } : room;
}

export function Home({
  surface,
  onSignUp,
  onFriends,
  onSettings,
}: {
  surface: Surface;
  onSignUp: () => void;
  onFriends: () => void;
  onSettings: () => void;
}) {
  const here = useHere();
  const account = useAccount();
  const signedIn = account.status === "active";
  const likes = useLikes();
  const mutedList = useMuted();
  const friendList = useFriends().data;
  const url = here?.room?.url ?? null;
  const room = useFreshRoom(url, useRoom(here?.room ?? null, account.me?.id ?? null));

  const muted = useMemo(() => new Set(mutedList.map((m) => m.id)), [mutedList]);
  const friends = useMemo(
    () => new Set(signedIn ? friendList?.friends.map((f) => f.id) : []),
    [signedIn, friendList],
  );
  const others = useMemo(() => room.people.filter((p) => p.id !== room.you), [room.people, room.you]);
  const messages = useMemo(() => room.messages.filter((m) => !muted.has(m.user_id)), [room.messages, muted]);
  const talk = useTalk(url, room.ready, room.messages, muted);

  const [person, setPerson] = useState<Person | null>(null);
  const openPerson = useCallback(
    (p: RoomPerson) => p.username && setPerson({ id: p.id, username: p.username }),
    [],
  );

  // ---- Next ----
  const [hops, setHops] = useState(0);
  const from = useRef<string | null>(null);
  const [leaving, setLeaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const going = useRef(false);
  const gameUrl = here?.game?.url ?? "";
  const away = leaving !== null && leaving === gameUrl;
  useEffect(() => {
    if (leaving === null) return;
    if (leaving !== gameUrl) return setLeaving(null);
    const t = window.setTimeout(() => setLeaving(null), HOP_GIVE_UP_MS);
    return () => window.clearTimeout(t);
  }, [leaving, gameUrl, hops]);
  useEffect(() => {
    if (!error) return;
    const t = window.setTimeout(() => setError(null), ERROR_MS);
    return () => window.clearTimeout(t);
  }, [error]);

  const next = () => {
    if (going.current) return;
    going.current = true;
    const trip = goNext(here?.tabId ?? null);
    from.current = gameUrl;
    setError(null);
    setHops((n) => n + 1);
    if (!calm()) setLeaving(gameUrl);
    trip
      .catch((e: unknown) => {
        setLeaving(null);
        setError(userFriendlyError(e, "Couldn't go. Try again."));
      })
      .finally(() => {
        going.current = false;
      });
  };

  // ---- Like ----
  const shelf = useRef<HTMLButtonElement>(null);
  const stageBox = useRef<HTMLDivElement>(null);
  const stopFlight = useRef<(() => void) | null>(null);
  // What was just asked for, until the tab says so too.
  const [wanted, setWanted] = useState<boolean | null>(null);
  useEffect(() => setWanted(null), [here?.likeId, gameUrl]);
  useEffect(() => () => stopFlight.current?.(), []);
  const liked = wanted ?? here?.likeId != null;
  const toggleLike = (target: Here) => {
    if (wanted !== null) return;
    let done: Promise<unknown>;
    if (target.likeId) {
      done = unlike(target.likeId);
      setWanted(false);
    } else {
      done = likeHere(target, signedIn);
      setWanted(true);
      const me = stageBox.current?.querySelector("[data-me-actor]");
      const page = target.game ?? target.page;
      if (me && page && shelf.current && !calm()) {
        stopFlight.current?.();
        stopFlight.current = flyToShelf(me, shelf.current, page);
        me.animate([{ transform: "none" }, { transform: "translateY(-20px)" }, { transform: "none" }], 420);
      }
    }
    done.catch((e: unknown) => {
      setWanted(null);
      stopFlight.current?.();
      setError(userFriendlyError(e, "Couldn't save."));
    });
  };

  const title = here?.game?.title ?? here?.page?.title ?? "";
  const inRoom = here?.room != null;
  const lastText = person ? [...messages].reverse().find((m) => m.user_id === person.id)?.text : undefined;

  return (
    <>
      <TopBar
        title={title || "Jamful"}
        count={inRoom && room.ready ? others.length + 1 : null}
        liked={liked}
        onLike={here?.page ? () => toggleLike(here) : undefined}
        shelfCount={likes.length}
        shelfRef={shelf}
        surface={surface}
        onFriends={onFriends}
        onSettings={onSettings}
      />
      <p className="sr-only-live" aria-live="polite">
        {talk.said}
      </p>
      {inRoom ? <Chat messages={messages} you={room.you} away={away} onPerson={setPerson} /> : <div className="flex-1" />}
      {inRoom && !signedIn ? (
        <div className="say">
          <button type="button" className="btn w-full" onClick={onSignUp}>
            Sign up to chat
          </button>
        </div>
      ) : inRoom && room.canPost ? (
        <Composer key={url} say={room.say} refused={room.refused} />
      ) : inRoom ? (
        <div className="say">
          <input className="field" aria-label="Message" placeholder="Message" disabled />
        </div>
      ) : null}
      {error ? (
        <p role="alert" className="error px-4 pb-1 text-center">
          {error}
        </p>
      ) : null}
      <div ref={stageBox}>
        <Stage
          url={url}
          others={others}
          you={room.you}
          friends={friends}
          muted={muted}
          talk={talk}
          hops={hops}
          away={away}
          arriving={url !== null && from.current !== null && url !== from.current}
          onPerson={openPerson}
        />
      </div>
      <button type="button" className="next" onClick={next}>
        Next
      </button>
      {person && url ? (
        <PersonSheet
          key={person.id}
          person={person}
          url={url}
          lastText={lastText}
          onSignUp={() => {
            setPerson(null);
            onSignUp();
          }}
          onClose={() => setPerson(null)}
        />
      ) : null}
    </>
  );
}
