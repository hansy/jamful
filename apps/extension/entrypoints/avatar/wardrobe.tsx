import { useMemo, useState } from "react";
import { Box, Eye, Shirt, Hand, Lock, LockOpen, Heart, ChevronLeft, ChevronRight, Check } from "lucide-react";
import {
  proportion,
  proportionRange,
  eyeRange,
  eyeScale,
  eyeGap,
  spacingStart,
  colors,
  swatches,
  details,
  choiceKey,
  variant,
  options,
  slots,
  adjustable,
  isEmpty,
  finishes,
  type Avatar,
  type Slot,
  type Trait,
} from "@jamful/avatar";
import { genreNames, matches } from "@jamful/avatar/collection";
import { MiniAvatar } from "../../components/mini-avatar";

const groups = [
  ["Body", Box, ["body", "limbs", "ears", "tail"]],
  ["Face", Eye, ["eyes", "brows", "hair", "beard", "mustache", "glasses", "face"]],
  ["Outfit", Shirt, ["head", "pin", "shirt", "wear", "outer", "shoulders", "waist", "feet"]],
  ["Gear", Hand, ["hand", "offhand", "back", "gloves", "wrists"]],
] as const;
export type Tab = (typeof groups)[number][2][number];
const labels: Record<Tab, string> = {
  body: "Shape",
  limbs: "Limbs",
  ears: "Features",
  tail: "Tail",
  eyes: "Eyes",
  brows: "Brows",
  hair: "Hair",
  beard: "Beard",
  mustache: "Mustache",
  glasses: "Eyewear",
  face: "Markings",
  head: "Headwear",
  pin: "Hat pins",
  shirt: "Clothing",
  wear: "Layers",
  outer: "Outerwear",
  shoulders: "Shoulders",
  waist: "Waist",
  feet: "Boots",
  hand: "Right hand",
  offhand: "Left hand",
  back: "Back",
  gloves: "Gloves",
  wrists: "Wrists",
};
const sliders: Partial<Record<Tab, Trait[]>> = {
  body: ["height", "width", "taper", "lean"],
  limbs: ["armLength", "legLength", "palmSize", "footSize", "thickness"],
  eyes: ["eyeSize", "spacing"],
};
type Entry = { id: string; label: string; value: Avatar; index: number };

function read<T>(key: string, fallback: T): T {
  try {
    return JSON.parse(localStorage.getItem(key) || "null") ?? fallback;
  } catch {
    return fallback;
  }
}
const favoriteKey = "jamful:items:v1";
function thumbnail(value: Avatar, tab: Tab) {
  const display = { ...value };
  for (const k of slots) if (k !== tab && isEmpty(k, 0)) display[k] = 0;
  if (tab === "hand" || tab === "offhand") display.idle = 0;
  if (tab === "eyes") Object.assign(display, { eyeSize: 50, spacing: 50 });
  if (tab === "pin") display.head = value.head || 5;
  if (tab === "mustache" || tab === "beard") display.eyes = 0;
  return display;
}
export function Wardrobe({
  a,
  tab,
  select,
  change,
  slide,
  paused,
  genre,
  setGenre,
  locked,
  setLocked,
}: {
  a: Avatar;
  tab: Tab;
  select: (id: Tab) => void;
  change: (v: Avatar) => void;
  slide: (v: Avatar, done: boolean) => void;
  paused: boolean;
  genre: string;
  setGenre: (s: string) => void;
  locked: Slot[];
  setLocked: (slots: Slot[]) => void;
}) {
  const current = groups.find(([, , tabs]) => (tabs as readonly string[]).includes(tab))!;
  const slot = tab;
  const [faves, favorite] = useState<string[]>(() => read(favoriteKey, []));
  const [only, filter] = useState(false);
  const [query, search] = useState("");
  const [page, turn] = useState(0);
  const [hover, preview] = useState<number | null>(null);
  const [error, warn] = useState("");
  const genreFilter = current[0] === "Outfit" || current[0] === "Gear" || tab === "glasses";
  function persist(key: string, next: unknown) {
    try {
      localStorage.setItem(key, JSON.stringify(next));
      warn("");
      return true;
    } catch {
      warn("Couldn’t save locally.");
      return false;
    }
  }
  function go(dest: Tab) {
    turn(0);
    filter(false);
    search("");
    preview(null);
    select(dest);
  }
  const entries = useMemo(() => {
    const list: Entry[] = options[slot].map((label, index) => ({
      id: slot + ":" + index,
      label,
      value: { ...a, [slot]: index },
      index,
    }));
    return list.filter(
      (e) =>
        (!only || faves.includes(e.id)) &&
        (!genreFilter || !genre || matches(slot, e.index, genre)) &&
        e.label.toLowerCase().includes(query.trim().toLowerCase()),
    );
  }, [slot, a, only, faves, genreFilter, genre, query]);
  const pageSize = adjustable.includes(tab) ? 6 : 9;
  const pages = Math.ceil(entries.length / pageSize);
  const active = Math.min(page, Math.max(0, pages - 1));
  const shown = useMemo(
    () =>
      entries
        .slice(active * pageSize, (active + 1) * pageSize)
        .map((e) => ({ ...e, display: thumbnail(e.value, tab) })),
    [active, entries, tab],
  );
  const editable = adjustable.includes(slot) && !isEmpty(slot, a[slot]) ? slot : null;
  const designs = useMemo(
    () =>
      (details(a, tab) ?? []).map(([label, ...styles], i) => ({
        label,
        styles: styles.map((style, n) => {
          const next = { ...a, [choiceKey(a, tab, i)]: n };
          return { style, next, display: thumbnail(next, tab) };
        }),
      })),
    [a, tab],
  );
  const colorKey = editable ? (`${editable}Color` as const) : "color";
  function slider(k: keyof Avatar, label: string) {
    const eyes = k === "eyeSize" || k === "spacing";
    const scaled = k in proportionRange;
    const value = scaled
      ? Math.round(proportion(a, k as keyof typeof proportionRange) * 100) + "%"
      : k === "eyeSize"
        ? Math.round(eyeScale(a) * 100) + "%"
        : k === "spacing"
          ? Math.round((eyeGap(a) / 0.246) * 100) + "%"
          : String(a[k] ?? 50);
    const min = k === "spacing" ? spacingStart(a) : eyes ? eyeRange.min : 0;
    return (
      <label key={k}>
        {eyes || scaled ? (
          <span className="eye-value">
            {label}
            <small>{value}</small>
          </span>
        ) : (
          label
        )}
        <input
          aria-label={label}
          aria-valuetext={value}
          type="range"
          min={min}
          max={eyes ? eyeRange.max : 100}
          value={Math.max(min, a[k] ?? 50)}
          title={value}
          onChange={(e) => slide({ ...a, [k]: e.target.valueAsNumber }, false)}
          onPointerUp={() => slide(a, true)}
          onPointerCancel={() => slide(a, true)}
          onKeyUp={() => slide(a, true)}
          onBlur={() => slide(a, true)}
        />
      </label>
    );
  }
  function selected(e: Entry) {
    return a[slot] === e.index;
  }
  const sub = current[2] as readonly Tab[];
  return (
    <div className="panel">
      <nav>
        {groups.map(([label, Icon, tabs]) => (
          <button key={label} aria-pressed={label === current[0]} onClick={() => go(tabs[0])}>
            <Icon />
            {label}
          </button>
        ))}
      </nav>
      <article>
        <div className="controls">
          <h2>{current[0]}</h2>
          {genreFilter && (
            <select
              aria-label="Genre"
              value={genre}
              onChange={(e) => {
                setGenre(e.target.value);
                turn(0);
              }}
            >
              <option value="">All genres</option>
              {genreNames.map((g) => (
                <option key={g}>{g}</option>
              ))}
            </select>
          )}
          <button
            aria-label="Favorites only"
            title="Favorites only"
            aria-pressed={only}
            onClick={() => {
              filter(!only);
              turn(0);
            }}
          >
            <Heart fill={only ? "currentColor" : "none"} />
          </button>
          <button
            aria-label={"Lock " + labels[slot]}
            title="Keep when randomizing"
            aria-pressed={locked.includes(slot)}
            onClick={() =>
              setLocked(locked.includes(slot) ? locked.filter((k) => k !== slot) : [...locked, slot])
            }
          >
            {locked.includes(slot) ? <Lock /> : <LockOpen />}
          </button>
        </div>
        {sub.length > 1 && (
          <div className="subnav">
            {sub.map((k) => (
              <button key={k} aria-pressed={tab === k} onClick={() => go(k)}>
                {labels[k]}
              </button>
            ))}
          </div>
        )}
        {error && <p role="alert">{error}</p>}
        <div className="paging">
          {options[slot].length > 12 ? (
            <input
              aria-label={"Search " + labels[tab]}
              placeholder={"Search " + labels[tab].toLowerCase()}
              type="search"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                turn(0);
              }}
            />
          ) : (
            <b>{labels[tab]}</b>
          )}
          {!isEmpty(slot, a[slot]) && isEmpty(slot, 0) && (
            <button onClick={() => change({ ...a, [slot]: 0 })}>Remove</button>
          )}
          {pages > 1 && (
            <>
              <button aria-label="Previous page" disabled={!active} onClick={() => turn(active - 1)}>
                <ChevronLeft />
              </button>
              {active + 1} / {pages}
              <button aria-label="Next page" disabled={active === pages - 1} onClick={() => turn(active + 1)}>
                <ChevronRight />
              </button>
            </>
          )}
        </div>
        {!shown.length && (
          <div className="empty">
            {only ? "No favorites here yet" : "No matches"}
            <button
              onClick={() => {
                setGenre("");
                go(tab);
              }}
            >
              Show all
            </button>
          </div>
        )}
        <div className="grid" data-category={tab}>
          {shown.map((e) => (
            <div className="choice" key={e.id}>
              <button
                className="tile"
                aria-pressed={selected(e)}
                onPointerEnter={() => preview(e.index)}
                onPointerLeave={() => preview(null)}
                onFocus={() => preview(e.index)}
                onBlur={() => preview(null)}
                onClick={() => change(e.value)}
              >
                <MiniAvatar avatar={e.display} detail={tab} moving={!paused && hover === e.index} />
                <span>{e.label}</span>
              </button>
              <button
                className="heart"
                aria-label={"Favorite " + e.label}
                aria-pressed={faves.includes(e.id)}
                onClick={() => {
                  const next = faves.includes(e.id) ? faves.filter((id) => id !== e.id) : [...faves, e.id];
                  if (persist(favoriteKey, next)) favorite(next);
                }}
              >
                <Heart fill={faves.includes(e.id) ? "currentColor" : "none"} />
              </button>
            </div>
          ))}
        </div>
        {tab === "body" && (
          <div className="finishes">
            {finishes.map((name, i) => (
              <button key={name} aria-pressed={i === a.finish} onClick={() => change({ ...a, finish: i })}>
                {name}
              </button>
            ))}
          </div>
        )}
        {sliders[tab] && (
          <div className="sliders">
            {sliders[tab]!.map((k) =>
              slider(k, k === "palmSize" ? "hand size" : k.replace(/[A-Z]/g, (m) => " " + m.toLowerCase())),
            )}
          </div>
        )}
        {(tab === "body" || editable) && (
          <div className="inspector">
            {editable && (
              <div className="designs">
                {designs.map(({ label, styles }, i) => (
                  <fieldset key={i}>
                    <legend>{label}</legend>
                    {styles.map(({ style, next, display }, n) => (
                      <button
                        key={style}
                        aria-label={style}
                        aria-pressed={variant(a, editable, i) === n}
                        onClick={() => change(next)}
                      >
                        <MiniAvatar avatar={display} detail={tab} isolate />
                        <span>{style}</span>
                      </button>
                    ))}
                  </fieldset>
                ))}
              </div>
            )}
            <div className="property">
              <b>{editable ? options[editable][a[editable]] : "Body"} color</b>
            </div>
            <div className="colors">
              {colors.map((c, i) => (
                <button
                  key={c}
                  title={swatches[i]}
                  aria-label={swatches[i]}
                  style={{ background: c }}
                  aria-pressed={a[colorKey] === i}
                  onClick={() => change({ ...a, [colorKey]: i })}
                >
                  {a[colorKey] === i && <Check />}
                </button>
              ))}
            </div>
          </div>
        )}
      </article>
    </div>
  );
}
