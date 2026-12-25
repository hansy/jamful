import { useMemo, useState, useRef, useEffect } from "react";
import { Box, Eye, Shirt, Hand, Check } from "lucide-react";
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
  type Trait,
} from "@jamful/avatar";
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

function thumbnail(value: Avatar, tab: Tab) {
  const display = { ...value };
  for (const k of slots) if (k !== tab && isEmpty(k, 0)) display[k] = 0;
  if (tab === "hand" || tab === "offhand") display.idle = 0;
  if (tab === "eyes") Object.assign(display, { eyeSize: 50, spacing: 50 });
  if (tab === "pin") display.head = value.head || 5;
  if (tab === "mustache" || tab === "beard") display.eyes = 0;
  return display;
}
// Walk around the hue wheel, then through the neutrals.
const wheel = [1, 8, 3, 7, 2, 6, 4, 0, 5, 12, 11, 15, 10, 14, 9, 13];
function ColorPicker({
  label,
  value,
  sample,
  sampleColor,
  choose,
}: {
  label: string;
  value: number;
  sample: number;
  sampleColor: (i: number | null) => void;
  choose: (i: number) => void;
}) {
  const palette = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  return (
    <>
      <button
        ref={trigger}
        className="color-trigger"
        popoverTarget="avatar-palette"
        aria-label={label + ", " + swatches[value]}
        title={label + " · " + swatches[value]}
      >
        <i style={{ background: colors[sample] }} />
      </button>
      <div
        ref={palette}
        id="avatar-palette"
        popover="auto"
        className="palette"
        role="group"
        aria-label={label}
        onToggle={(e) => {
          if (!e.currentTarget.matches(":popover-open")) sampleColor(null);
        }}
        onPointerLeave={() => sampleColor(null)}
        onBlur={(e) => {
          if (!e.currentTarget.contains(e.relatedTarget)) sampleColor(null);
        }}
        onKeyDown={(e) => {
          const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
          if (!step) return;
          e.preventDefault();
          const buttons = Array.from(e.currentTarget.querySelectorAll("button"));
          buttons[
            (buttons.indexOf(e.target as HTMLButtonElement) + step + buttons.length) % buttons.length
          ].focus({ preventScroll: true });
        }}
      >
        <div className="sample" aria-hidden>
          <i style={{ background: colors[sample] }} />
          {swatches[sample]}
        </div>
        {wheel.map((i, n) => {
          const angle = (n * 2 * Math.PI) / wheel.length;
          return (
            <button
              key={i}
              aria-label={swatches[i]}
              aria-pressed={value === i}
              style={{
                background: colors[i],
                left: 50 + 39 * Math.sin(angle) + "%",
                top: 50 - 39 * Math.cos(angle) + "%",
              }}
              onPointerEnter={(e) => {
                if (e.pointerType !== "touch") sampleColor(i);
              }}
              onFocus={() => sampleColor(i)}
              onClick={() => {
                sampleColor(null);
                choose(i);
                palette.current?.hidePopover();
                trigger.current?.focus({ preventScroll: true });
              }}
            >
              {value === i && <Check />}
            </button>
          );
        })}
      </div>
    </>
  );
}

export function Wardrobe({
  a,
  tab,
  select,
  change,
  tryOn,
  slide,
}: {
  a: Avatar;
  tab: Tab;
  select: (id: Tab) => void;
  tryOn: (v: Avatar | null) => void;
  change: (v: Avatar) => void;
  slide: (v: Avatar) => void;
}) {
  const current = groups.find(([, , tabs]) => (tabs as readonly string[]).includes(tab))!;
  const slot = tab;
  const editable = adjustable.includes(slot) && !isEmpty(slot, a[slot]) ? slot : null;
  const colorKey = editable ? (`${editable}Color` as const) : "color";
  const [tint, setTint] = useState<Avatar | null>(null);
  useEffect(() => setTint(null), [tab, a]);
  // Draw the stage immediately. Only rebuild the grid once the pointer settles.
  const [settledTint, settle] = useState<Avatar | null>(null);
  useEffect(() => {
    if (!tint) {
      settle(null);
      return;
    }
    const id = window.setTimeout(() => settle(tint), 90);
    return () => clearTimeout(id);
  }, [tint]);
  const thumbnails = tint && settledTint ? settledTint : a;
  const pending = useRef<number | undefined>(undefined);
  const leaving = useRef<number | undefined>(undefined);
  function stopTimers() {
    clearTimeout(pending.current);
    clearTimeout(leaving.current);
    pending.current = undefined;
  }
  useEffect(() => stopTimers, []);
  function cancel() {
    stopTimers();
    tryOn(null);
  }
  function leave() {
    stopTimers();
    // Cross a gap between tiles without flashing the equipped item.
    leaving.current = window.setTimeout(() => tryOn(null), 90);
  }
  function sampleColor(i: number | null) {
    stopTimers();
    const next = i === null || i === a[colorKey] ? null : { ...a, [colorKey]: i };
    setTint(next);
    tryOn(next);
  }
  function audition(next: Avatar, selected: boolean) {
    return {
      "data-try-on": "",
      // Opening or dismissing an overlay fires pointerenter on stationary tiles.
      onPointerMove(e: React.PointerEvent) {
        if (pending.current !== undefined) return;
        if (e.pointerType === "touch" || e.buttons || document.querySelector(".palette:popover-open")) return;
        clearTimeout(leaving.current);
        pending.current = window.setTimeout(() => tryOn(selected ? null : next), 110);
      },
      onPointerLeave: leave,
      onFocus(e: React.FocusEvent) {
        if (e.target.matches(":focus-visible")) {
          stopTimers();
          tryOn(selected ? null : next);
        }
      },
      onBlur(e: React.FocusEvent) {
        // The previous button blurs on mouse-down, before the new button commits.
        if (e.relatedTarget instanceof Element && e.relatedTarget.hasAttribute("data-try-on")) return;
        cancel();
      },
      onClick() {
        stopTimers();
        change(next);
      },
    };
  }
  const finishChoices = useMemo(() => finishes.map((_, finish) => ({ ...a, finish })), [a]);
  const remembered = useRef(new Map<string, Tab>());
  function go(dest: Tab) {
    remembered.current.set(current[0], tab);
    cancel();
    setTint(null);
    select(dest);
  }
  const grid = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(new Set<number>());
  useEffect(() => {
    const root = grid.current!;
    const observer = new IntersectionObserver(
      (entries) => {
        setVisible((previous) => {
          const next = new Set(previous);
          for (const entry of entries) {
            const index = Number((entry.target as HTMLElement).dataset.index);
            if (entry.isIntersecting) next.add(index);
            else next.delete(index);
          }
          return next;
        });
      },
      { root, rootMargin: "100px 0px" },
    );
    for (const child of root.children) observer.observe(child);
    return () => observer.disconnect();
  }, [tab]);
  const selectedIndex = a[slot];
  useEffect(() => {
    const root = grid.current!;
    const tile = root.children[selectedIndex];
    if (!tile) return;
    const observer = new ResizeObserver(() => {
      const bounds = root.getBoundingClientRect();
      const item = tile.getBoundingClientRect();
      if (item.top < bounds.top + 4 || item.height >= bounds.height - 8)
        root.scrollTop += item.top - bounds.top - 4;
      else if (item.bottom > bounds.bottom - 4) root.scrollTop += item.bottom - bounds.bottom + 4;
    });
    observer.observe(root);
    return () => observer.disconnect();
  }, [tab, selectedIndex]);
  const shown = useMemo(
    () =>
      options[slot].map((label, index) => {
        const value = { ...a, [slot]: index };
        return {
          id: slot + ":" + index,
          label,
          index,
          value,
          display: thumbnail({ ...thumbnails, [slot]: index }, tab),
        };
      }),
    [slot, a, thumbnails],
  );
  const designs = useMemo(
    () =>
      (details(a, tab) ?? []).map(([label, ...styles], i) => ({
        label,
        styles: styles.map((style, n) => {
          const next = { ...a, [choiceKey(a, tab, i)]: n };
          return { style, next, display: thumbnail({ ...thumbnails, [choiceKey(a, tab, i)]: n }, tab) };
        }),
      })),
    [a, tab, thumbnails],
  );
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
          title={value + " · Double-click to reset"}
          onDoubleClick={() => slide({ ...a, [k]: Math.max(min, 50) })}
          onChange={(e) => slide({ ...a, [k]: e.target.valueAsNumber })}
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
          <button
            key={label}
            aria-pressed={label === current[0]}
            onClick={() => go(label === current[0] ? tab : (remembered.current.get(label) ?? tabs[0]))}
          >
            <Icon />
            {label}
          </button>
        ))}
      </nav>
      <article>
        <div className="category-row">
          {sub.length > 1 && (
            <div className="subnav">
              {sub.map((k) => (
                <button key={k} aria-pressed={tab === k} onClick={() => go(k)}>
                  {labels[k]}
                </button>
              ))}
            </div>
          )}
          {adjustable.includes(slot) && !editable && <span className="color-space" aria-hidden />}
          {(tab === "body" || editable) && (
            <ColorPicker
              key={tab}
              label={editable ? options[editable][a[editable]] + " color" : "Body color"}
              value={a[colorKey]}
              sample={tint?.[colorKey] ?? a[colorKey]}
              sampleColor={sampleColor}
              choose={(i) => change({ ...a, [colorKey]: i })}
            />
          )}
        </div>
        <div
          className="grid"
          onScroll={() => {
            if (pending.current !== undefined) cancel();
          }}
          data-category={tab}
          key={tab}
          ref={grid}
          role="group"
          aria-label={labels[tab]}
        >
          {shown.map((e) => (
            <div className="choice" data-index={e.index} key={e.id}>
              <button className="tile" aria-pressed={selected(e)} {...audition(e.value, selected(e))}>
                {visible.has(e.index) ? <MiniAvatar avatar={e.display} detail={tab} /> : <i aria-hidden />}
                <span>{e.label}</span>
              </button>
            </div>
          ))}
        </div>
        {(sliders[tab] || editable) && (
          <div className="adjustments">
            {tab === "body" && (
              <div className="finishes">
                {finishes.map((name, i) => (
                  <button
                    key={name}
                    aria-pressed={i === a.finish}
                    {...audition(finishChoices[i], i === a.finish)}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
            {sliders[tab] && (
              <div className="sliders">
                {sliders[tab]!.map((k) =>
                  slider(
                    k,
                    k === "palmSize" ? "hand size" : k.replace(/[A-Z]/g, (m) => " " + m.toLowerCase()),
                  ),
                )}
              </div>
            )}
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
                        {...audition(next, variant(a, editable, i) === n)}
                      >
                        <MiniAvatar avatar={display} detail={tab} isolate />
                        <span>{style}</span>
                      </button>
                    ))}
                  </fieldset>
                ))}
              </div>
            )}
          </div>
        )}
      </article>
    </div>
  );
}
