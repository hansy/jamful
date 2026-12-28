import { useEffect, useRef, useState, type ReactNode } from "react";

/** Rows kept ready above and below what is on screen. */
const AHEAD = 8;

function scrollerOf(element: Element): Element {
  let node = element.parentElement;
  while (node && !/auto|scroll/.test(getComputedStyle(node).overflowY)) node = node.parentElement;
  return node ?? document.documentElement;
}

/** A list of any length: only the rows near what is on screen are in the page. All are `pitch` px high, gap included. */
export function Rows<T>({
  items,
  pitch,
  idOf,
  onEnd,
  children,
}: {
  items: readonly T[];
  pitch: number;
  idOf: (item: T) => string;
  /** The last row is near, so there may be more to load. Called again for every length of the list. */
  onEnd?: () => void;
  children: (item: T) => ReactNode;
}) {
  const ref = useRef<HTMLUListElement>(null);
  const [{ from, to }, setRange] = useState({ from: 0, to: 24 });

  useEffect(() => {
    const list = ref.current!;
    const view = scrollerOf(list);
    const look = () => {
      const above = view.getBoundingClientRect().top - list.getBoundingClientRect().top;
      const from = Math.max(0, Math.floor(above / pitch) - AHEAD);
      const to = Math.max(0, Math.ceil((above + view.clientHeight) / pitch) + AHEAD);
      setRange((was) => (was.from === from && was.to === to ? was : { from, to }));
    };
    look();
    view.addEventListener("scroll", look, { passive: true });
    // What is above the list can grow and shrink too.
    const sizes = new ResizeObserver(look);
    sizes.observe(view);
    if (view.firstElementChild) sizes.observe(view.firstElementChild);
    return () => {
      view.removeEventListener("scroll", look);
      sizes.disconnect();
    };
  }, [pitch]);

  // An empty list is one that is still coming.
  const near = items.length > 0 && to >= items.length;
  const reached = useRef(onEnd);
  reached.current = onEnd;
  useEffect(() => {
    if (near) reached.current?.();
  }, [near, items.length]);

  // Removing someone takes the focused button with it: go on from the row that took its place.
  const focused = useRef(-1);
  const count = useRef(items.length);
  // The last one takes the whole list with it.
  useEffect(
    () => () => {
      if (focused.current < 0) return;
      setTimeout(() => {
        if (document.activeElement === document.body) document.getElementById("title")?.focus();
      }, 250);
    },
    [],
  );
  useEffect(() => {
    const fewer = items.length < count.current;
    count.current = items.length;
    if (!fewer || focused.current < 0) return;
    const timer = setTimeout(() => {
      if (document.activeElement !== document.body) return;
      const row = ref.current?.querySelector(`[aria-posinset="${Math.min(focused.current + 1, items.length)}"]`);
      row?.querySelector<HTMLElement>("button")?.focus();
    }, 200); // a closing sheet has let go of the focus by then
    return () => clearTimeout(timer);
  }, [items.length]);

  return (
    <ul ref={ref} style={{ height: items.length * pitch, paddingTop: Math.min(from, items.length) * pitch }}>
      {items.slice(from, to).map((item, i) => (
        <li
          key={idOf(item)}
          aria-setsize={items.length}
          aria-posinset={from + i + 1}
          onFocus={() => {
            focused.current = from + i;
          }}
          style={{ height: pitch }}
        >
          {children(item)}
        </li>
      ))}
    </ul>
  );
}
