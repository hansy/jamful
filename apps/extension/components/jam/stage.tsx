/** You and everyone in the room. Press next and the ground slides away under you. */
import { memo, useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from "react";
import type { RoomPerson } from "@jamful/shared";
import { openAvatar } from "../../lib/client";
import { PlayerAvatar } from "../player-avatar";
import { Character } from "../character";
import { crowdScale, ROW_HEIGHT, spotsFor, type Spot } from "./crowd-layout";
import type { Talk } from "./use-talk";

const LEAVE_MS = 250;
const LOOK_MS = 1700;

const HOP: Keyframe[] = [
  { transform: "none" },
  { transform: "scale(1.26,.68)", offset: 0.14, easing: "cubic-bezier(.1,.8,.4,1)" },
  { transform: "translateY(-30px) scale(.84,1.24) rotate(7deg)", offset: 0.28, easing: "cubic-bezier(.2,.6,.5,1)" },
  { transform: "translateY(-78px) rotate(-3deg)", offset: 0.5, easing: "cubic-bezier(.5,0,.9,.4)" },
  { transform: "translateY(-3px) scale(.88,1.16) rotate(-5deg)", offset: 0.8 },
  { transform: "scale(1.32,.64)", offset: 0.87, easing: "ease-out" },
  { transform: "scale(.95,1.07)", offset: 0.95 },
  { transform: "none" },
];

export const calm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const look = (dx: number, up = -0.5) =>
  ({ "--ex": `${Math.max(-3.4, Math.min(3.4, dx / 22))}px`, "--ey": `${up}px` }) as CSSProperties;

/** Keeps people who left for a moment, so they can fade out where they stood. */
function useLingering(people: RoomPerson[]): { person: RoomPerson; leaving: boolean }[] {
  const [gone, setGone] = useState<RoomPerson[]>([]);
  const before = useRef(people);
  useEffect(() => {
    const here = new Set(people.map((p) => p.id));
    const left = before.current.filter((p) => !here.has(p.id));
    before.current = people;
    const again = new Set(left.map((p) => p.id));
    if (left.length) setGone((g) => [...g.filter((p) => !here.has(p.id) && !again.has(p.id)), ...left]);
  }, [people]);
  useEffect(() => {
    if (!gone.length) return;
    const t = window.setTimeout(() => setGone([]), LEAVE_MS);
    return () => window.clearTimeout(t);
  }, [gone]);
  const here = new Set(people.map((p) => p.id));
  return [
    ...people.map((person) => ({ person, leaving: false })),
    ...gone.filter((p) => !here.has(p.id)).map((person) => ({ person, leaving: true })),
  ];
}

type Props = {
  /** The room's game, so each room is its own crowd. */
  url: string | null;
  /** Everyone but you. */
  others: RoomPerson[];
  you: string | null;
  friends: ReadonlySet<string>;
  muted: ReadonlySet<string>;
  talk: Talk;
  /** Counts presses of Next; each one makes you hop. */
  hops: number;
  /** The crowd you are leaving. */
  away: boolean;
  /** This crowd is one you hopped to: it slides in. */
  arriving: boolean;
  onPerson: (person: RoomPerson) => void;
};

export const Stage = memo(function Stage({ url, others, you, friends, muted, talk, hops, away, arriving, onPerson }: Props) {
  const stage = useRef<HTMLDivElement>(null);
  const me = useRef<HTMLButtonElement>(null);
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = stage.current!;
    setWidth(el.clientWidth);
    const observer = new ResizeObserver(() => setWidth(el.clientWidth));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (hops > 0 && !calm()) me.current?.animate(HOP, { duration: 860 });
  }, [hops]);

  const shown = useLingering(others);
  // Everyone keeps their place while others come and go.
  const places = useRef(new Map<string, number>());
  const spots = spotsFor(shown.length);
  const present = new Set(shown.map((s) => s.person.id));
  for (const [id, i] of places.current) if (!present.has(id) || i >= spots.length) places.current.delete(id);
  const taken = new Set(places.current.values());
  let free = 0;
  for (const { person } of shown) {
    if (places.current.has(person.id)) continue;
    while (taken.has(free)) free += 1;
    if (free >= spots.length) break;
    places.current.set(person.id, free);
    taken.add(free);
  }
  const placed = shown.flatMap((s) => {
    const i = places.current.get(s.person.id);
    return i === undefined ? [] : [{ ...s, spot: spots[i] as Spot }];
  });
  const scale = crowdScale(others.length, width, Math.max(0, ...placed.map((p) => Math.abs(p.spot.x))));

  // After a hop, once the new crowd is there, everyone turns to look at you.
  const [landed, setLanded] = useState(false);
  const hopped = useRef(0);
  useEffect(() => {
    if (away || !hops || hopped.current === hops || !others.length) return;
    hopped.current = hops;
    setLanded(true);
  }, [hops, away, others.length]);
  useEffect(() => {
    if (!landed) return;
    const t = window.setTimeout(() => setLanded(false), LOOK_MS);
    return () => window.clearTimeout(t);
  }, [landed]);

  const xOf = (id: string) => (id === you ? 0 : (placed.find((p) => p.person.id === id)?.spot.x ?? 0) * scale);
  const speakerX = talk.speaker ? xOf(talk.speaker) : null;
  const gaze = (id: string, x: number) =>
    speakerX !== null && talk.speaker !== id ? look(speakerX - x) : landed ? look(-x, 0) : undefined;
  const bubble = (id: string, x: number) => {
    const text = talk.saying.get(id);
    if (text === undefined) return null;
    // Kept inside the stage when the speaker stands near an edge.
    const room = Math.max(0, width / 2 - 79);
    const shift = Math.max(-room, Math.min(room, x)) - x;
    return (
      <span aria-hidden="true" className="think" style={{ transform: `translateX(calc(-50% + ${shift}px))` }}>
        {text}
      </span>
    );
  };
  const mine = you ?? "";

  return (
    <div ref={stage} className="stage" style={{ "--s": scale } as CSSProperties}>
      <div key={url ?? ""} className={`crowd${away ? " away" : arriving ? " in" : ""}`}>
        {placed.map(({ person, spot, leaving }) => {
          const x = spot.x * scale;
          const friend = friends.has(person.id);
          const saying = talk.saying.has(person.id);
          const off = muted.has(person.id);
          const cls = [
            "spot arrive",
            leaving && "leaving",
            off && "off",
            saying && "talk",
            landed && others.length === 1 && "excited",
          ];
          return (
            <span
              key={person.id}
              data-id={person.id}
              className={cls.filter(Boolean).join(" ")}
              style={{
                transform: `translate(${x}px, ${-spot.row * ROW_HEIGHT}px)`,
                zIndex: 4 - spot.row,
                ...gaze(person.id, x),
              }}
            >
              <span className="grow-box">
                {person.username && !leaving ? (
                  <button type="button" className="actor" aria-label={person.username} onClick={() => onPerson(person)}>
                    <Character seed={person.username} />
                  </button>
                ) : (
                  <span className="actor">
                    <Character seed={person.username ?? person.id} />
                  </span>
                )}
              </span>
              {saying ? bubble(person.id, x) : friend ? <span className="tag">{person.username}</span> : null}
            </span>
          );
        })}
      </div>
      <span
        data-me
        className={`spot me${talk.saying.has(mine) ? " talk" : ""}`}
        style={speakerX !== null && talk.speaker !== mine ? look(speakerX) : away ? look(70) : undefined}
      >
        <span className="grow-box">
          <button type="button" ref={me} className="actor" data-me-actor aria-label="Edit avatar" title="Edit avatar" onClick={openAvatar}>
            <PlayerAvatar moving />
          </button>
        </span>
        {bubble(mine, 0)}
      </span>
    </div>
  );
});
