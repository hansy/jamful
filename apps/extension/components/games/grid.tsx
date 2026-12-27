import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";

/** Rows drawn above and below the screen, enough for Tab and a fast scroll. */
const EXTRA_ROWS = 3;

type View = { width: number; first: number; last: number };

/** On a phone-wide grid the gaps close up and `narrowMin` applies. */
function shape(width: number, min: number, narrowMin: number) {
  const narrow = window.innerWidth < 640;
  const gapX = narrow ? 12 : 20;
  const columns = Math.max(1, Math.floor((width + gapX) / ((narrow ? narrowMin : min) + gapX)));
  return { gapX, gapY: narrow ? 14 : 24, columns };
}

/**
 * A grid of equally shaped tiles that only draws the rows near the screen. Every tile's place is
 * arithmetic, so nothing moves when a picture arrives.
 */
export function Grid<T>({
  items,
  keyOf,
  children,
  min,
  narrowMin = min,
  ratio,
  label,
  keep,
}: {
  items: readonly T[];
  keyOf: (item: T) => string;
  children: (item: T) => ReactNode;
  /** The narrowest a tile may be. */
  min: number;
  narrowMin?: number;
  /** Height over width. */
  ratio: number;
  label: string;
  /** Drawn wherever it is, because it is about to be focused. */
  keep?: string | null;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [view, setView] = useState<View>({ width: 0, first: 0, last: 0 });
  // A focused tile stays drawn when it is scrolled away, or focus would be lost.
  const [focused, setFocused] = useState<string | null>(null);

  const { gapX, gapY, columns } = shape(view.width, min, narrowMin);
  const width = Math.max(0, (view.width - gapX * (columns - 1)) / columns);
  const height = width * ratio;
  const step = height + gapY;
  const rows = Math.ceil(items.length / columns);

  const measure = useCallback(() => {
    const box = ref.current?.getBoundingClientRect();
    if (!box) return;
    const { gapX, gapY, columns } = shape(box.width, min, narrowMin);
    const step = ((box.width - gapX * (columns - 1)) / columns) * ratio + gapY;
    const first = Math.max(0, Math.floor(-box.top / step) - EXTRA_ROWS);
    const last = Math.max(0, Math.ceil((window.innerHeight - box.top) / step) + EXTRA_ROWS);
    setView((was) =>
      was.width === box.width && was.first === first && was.last === last ? was : { width: box.width, first, last },
    );
  }, [min, narrowMin, ratio]);

  // Also after every render: what is above may have changed height.
  useLayoutEffect(measure);
  useEffect(() => {
    const resized = new ResizeObserver(measure);
    resized.observe(ref.current!);
    window.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    return () => {
      resized.disconnect();
      window.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
    };
  }, [measure]);

  const shown: number[] = [];
  if (view.width) {
    const from = view.first * columns;
    const to = Math.min(items.length, view.last * columns);
    for (let i = from; i < to; i++) shown.push(i);
    for (const key of [focused, keep]) {
      if (key == null) continue;
      const at = items.findIndex((item) => keyOf(item) === key);
      if (at >= 0 && !shown.includes(at)) shown.push(at);
    }
    shown.sort((a, b) => a - b);
  }

  return (
    <div
      ref={ref}
      role="list"
      aria-label={label}
      className="relative"
      style={{ height: rows ? rows * step - gapY : 0 }}
    >
      {shown.map((i) => {
        const item = items[i]!;
        const key = keyOf(item);
        return (
          <div
            key={key}
            role="listitem"
            aria-setsize={items.length}
            aria-posinset={i + 1}
            data-key={key}
            className="absolute"
            style={{ left: (i % columns) * (width + gapX), top: Math.floor(i / columns) * step, width, height }}
            onFocus={() => setFocused(key)}
            onBlur={(e) => !e.currentTarget.contains(e.relatedTarget) && setFocused(null)}
          >
            {children(item)}
          </div>
        );
      })}
    </div>
  );
}
