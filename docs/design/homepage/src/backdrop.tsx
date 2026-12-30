import { useEffect, useRef } from "react";
import type { Step } from "./browser";

export const COLORS: Record<Step, string> = { top: "#f5a524", random: "#a893ff", save: "#56cf98", show: "#ff8fb8", friends: "#6cc4ff", squad: "#ff9166", avatar: "#ffd43d" };
const calm = matchMedia("(prefers-reduced-motion: reduce)");
/** How much the tiles stand out, the same everywhere: words go over them. */
const M = 0.35;

type Rgb = [number, number, number];
const rgb = (h: string): Rgb => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Rgb;
const mix = (a: Rgb, b: Rgb, k: number): Rgb => a.map((v, i) => v + (b[i]! - v) * k) as Rgb;
const css = (c: Rgb) => `rgb(${c.map(Math.round).join()})`;
const LIGHT: Rgb = [255, 255, 255];
// Darker by more of the same colour, or blue turns grey.
const deep = (c: Rgb, k: number): Rgb => { const m = Math.max(...c); return c.map((v) => v * (1 - k) - (m - v) * k * 0.35) as Rgb; };
const shades = (h: string) => { const c = rgb(h); return { top: c, alt: mix(c, LIGHT, 0.08 * M), low: deep(c, 0.025 * M), gap: deep(c, 0.065 * M), edge: deep(c, 0.13 * M), shine: mix(c, LIGHT, 0.26 * M), mark: deep(c, 0.12 * M) }; };
const SHADES = Object.fromEntries(Object.entries(COLORS).map(([k, v]) => [k, shades(v)])) as Record<Step, ReturnType<typeof shades>>;

// Drawn on a 24 by 24 square.
const dot = (x: number, y: number, r = 2.5) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
const MARK = {
  dice: dot(6, 6) + dot(18, 6) + dot(12, 12) + dot(6, 18) + dot(18, 18),
  three: dot(6, 18) + dot(12, 12) + dot(18, 6),
  pad: "M9 3.5a1.5 1.5 0 0 1 1.5-1.5h3a1.5 1.5 0 0 1 1.5 1.5V9h5.5a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5H15v5.5a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 9 20.500V15H3.500A1.500 1.500 0 0 1 2 13.500v-3A1.500 1.500 0 0 1 3.500 9H9Z",
  save: "M6 4.500A2.500 2.500 0 0 1 8.500 2h7A2.500 2.500 0 0 1 18 4.500V21a1 1 0 0 1-1.600.8L12 18.500l-4.400 3.300A1 1 0 0 1 6 21Z",
  heart: "M12 21C5 16 2 12.500 2 8.500A5.500 5.500 0 0 1 12 5.300 5.500 5.500 0 0 1 22 8.500C22 12.500 19 16 12 21Z",
  star: "M12 1.800l3.100 6.400 7 1-5.100 4.900 1.300 7L12 17.700l-6.300 3.400 1.300-7L1.900 9.200l7-1Z",
  play: "M6 4.200c0-1.600 1.700-2.500 3-1.700l12 7.800c1.200.8 1.200 2.600 0 3.400L9 21.500c-1.300.8-3-.1-3-1.700Z",
  smile: dot(7, 7.500, 2.300) + dot(17, 7.500, 2.300) + "M4.200 13.500a1.500 1.500 0 0 1 2.700-.9c2.200 3.700 8 3.700 10.200 0a1.500 1.500 0 0 1 2.700.9C18 22 6 22 4.200 13.500Z",
  hat: "M2 19.500c0-1 1-1.500 2.500-1.500h1.300L11 3.200c.5-1.300 2-1.600 3-.7l3 2.700-1.700.4L18.200 18h1.300c1.500 0 2.500.5 2.500 1.500S20.500 21.500 12 21.500 2 20.500 2 19.500Z",
};
const PATH = Object.fromEntries(Object.entries(MARK).map(([k, d]) => [k, new Path2D(d)])) as Record<keyof typeof MARK, Path2D>;
const MARKS: Record<Step, (keyof typeof MARK)[]> = { top: ["pad", "dice", "star", "play", "heart"], random: ["dice", "three"], save: ["save", "heart"], show: ["star"], friends: ["play", "smile"], squad: ["smile", "pad"], avatar: ["hat", "star"] };
const rand = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** Something happened there: the tiles around it go down and up again. */
let splashes: { x: number; y: number; t: number }[] = [], wake = () => {};
export const splash = (x: number, y: number) => { splashes = [...splashes.slice(-3), { x, y, t: performance.now() }]; wake(); };

const STEPS = Object.keys(COLORS) as Step[], TURN = 440;
/** Where the page rests for each chapter. Measured only when the page changes size: doing it on every frame costs Safari half its speed. */
let rests = [0];
const measure = () => { const small = innerWidth < 860; rests = [0, ...[...document.querySelectorAll<HTMLElement>(".chapters section > div")].map((e) => { const b = e.getBoundingClientRect(); return scrollY + (small ? b.top - parseFloat(getComputedStyle(e).scrollMarginTop) : b.top + b.height / 2 - innerHeight / 2); })]; };
/** Which two chapters the page is between, and how far along: 0 at rest on the first, 1 at rest on the second. */
function between(): [Step, Step, number] {
  const y = scrollY, i = Math.max(0, rests.findLastIndex((r) => r <= y + 1)), n = Math.min(i + 1, rests.length - 1);
  return [STEPS[i]!, STEPS[n]!, n === i ? 0 : Math.max(0, (y - rests[i]!) / (rests[n]! - rests[i]!))];
}

function Tiles() {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!, g = c.getContext("2d")!; let W = 0, H = 0, size = 0, cols = 0, x0 = 0, id = 0, last = 0, seen = true, all = true;
    type Tile = { from: Step; to: Step; at: number; down: number; live: boolean }; let tiles: Tile[] = [];
    // The next colour comes up from the bottom with the scroll, a little unevenly, and is there before the page rests.
    const wanted = () => { const [a, b, k] = between(), q = Math.min(1, Math.max(0, (k - 0.03) / 0.76)); return (i: number) => (q > (1 - Math.min(1, ((Math.floor(i / cols) + 0.5) * size) / H)) * 0.78 + rand(i) * 0.2 ? b : a); };
    const fit = () => {
      const w = c.clientWidth, h = c.clientHeight, s = w < 860 ? 62 : 92; if (w === W && h === H) return;
      const d = Math.min(2, devicePixelRatio), n = Math.ceil(w / s) + 1, rows = Math.ceil(h / s) + 1;
      const fresh = n * rows !== tiles.length || n !== cols; W = w; H = h; size = s; cols = n;
      if (fresh) { const want = wanted(); tiles = Array.from({ length: n * rows }, (_, i) => ({ from: want(i), to: want(i), at: -1e9, down: 0, live: false })); } x0 = (w - n * s) / 2; c.width = w * d; c.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); all = true; ask();
    };
    const draw = (g: CanvasRenderingContext2D, s: Step, i: number, x: number, y: number, down: number, sy: number) => {
      const k = SHADES[s], n = s.length * 13 + i, r = rand(n), a = size - 7, e = 6 * (1 - down), top = 3.5 + 5 * down, mid = y + size / 2;
      g.save(); g.translate(x + 3.5, mid); g.scale(1, sy); g.translate(0, -size / 2);
      g.fillStyle = css(k.edge); g.beginPath(); g.roundRect(0, top, a, a - 5 * down, 17); g.fill();
      const f = down > 0.03 ? mix(k.top, k.low, down) : r < 0.16 ? k.alt : r > 0.86 ? k.low : k.top;
      g.fillStyle = css(k.shine); g.beginPath(); g.roundRect(0, top, a, a - e - 5 * down, 17); g.fill();
      g.fillStyle = css(f); g.beginPath(); g.roundRect(0, top + 1.6 * (1 - down), a, a - e - 5 * down - 1.6 * (1 - down), 17); g.fill();
      if (rand(n * 3.7) < 0.12) { const m = MARKS[s], z = size / 52; g.translate(a / 2 - 12 * z, top + (a - e - 5 * down) / 2 - 12 * z); g.scale(z, z); g.fillStyle = css(k.shine); g.globalAlpha = 0.7; g.translate(0, 1.1); g.fill(PATH[m[Math.floor(rand(n * 9.1) * m.length)]!]); g.translate(0, -1.1); g.globalAlpha = 1; g.fillStyle = css(k.mark); g.fill(PATH[m[Math.floor(rand(n * 9.1) * m.length)]!]); }
      g.restore();
    };
    // Each kind of button is drawn once and stamped from then on. Only a pressed one is drawn by hand.
    const stamps = new Map<string, HTMLCanvasElement>(); let cut = 0;
    const face = (s: Step, i: number, x: number, y: number, down: number, sy: number) => {
      if (down) return draw(g, s, i, x, y, down, sy);
      const d = Math.min(2, devicePixelRatio); if (cut !== size * d) { stamps.clear(); cut = size * d; }
      const n = s.length * 13 + i, r = rand(n), m = MARKS[s], id = `${s}${r < 0.16 ? 1 : r > 0.86 ? 2 : 0}${rand(n * 3.7) < 0.12 ? m[Math.floor(rand(n * 9.1) * m.length)] : ""}`;
      let p = stamps.get(id); if (!p) { p = document.createElement("canvas"); p.width = p.height = size * d; const q = p.getContext("2d")!; q.scale(d, d); draw(q, s, i, 0, 0, 0, 1); stamps.set(id, p); }
      g.drawImage(p, x, y + (size / 2) * (1 - sy), size, size * sy);
    };
    const frame = (ms: number) => {
      id = 0; const dt = Math.min(0.05, (ms - last) / 1000 || 0.016); last = ms; let busy = false;
      const goal = wanted();
      splashes = splashes.filter((s) => ms - s.t < 1500); const b = splashes.length ? c.getBoundingClientRect() : { left: 0, top: 0 }; if (splashes.length) busy = true;
      for (let i = 0; i < tiles.length; i++) {
        const t = tiles[i]!, cx = i % cols, cy = Math.floor(i / cols), x = x0 + cx * size, y = cy * size, to = goal(i); let k = (ms - t.at) / TURN, want = 0;
        if (to !== t.to) {
          // Halfway round already: go on from there, forwards or back.
          if (k >= 1 || calm.matches) { t.from = t.to; t.at = calm.matches ? -1e9 : ms; } else if (k > 0.5 || to === t.from) { t.from = t.to; t.at = ms - (1 - k) * TURN; }
          t.to = to; t.live = true; k = (ms - t.at) / TURN;
        }
        for (const s of splashes) { const far = Math.hypot(x + size / 2 - s.x + b.left, y + size / 2 - s.y + b.top) - (ms - s.t) * 0.95; if (far < 0 && far > -90) want = 1; }
        t.down += (want - t.down) * (1 - Math.exp(-(want ? 26 : 7) * dt)); if (t.down < 0.004 && !want) t.down = 0; if (t.down && t.down < 0.996) busy = true;
        if (k < 1 || t.down) { busy = true; t.live = true; } else if (!t.live && !all) continue; else t.live = false;
        const side = k < 0.5 ? t.from : t.to, turn = k > 0 && k < 1 ? Math.abs(Math.cos(k * Math.PI)) : 1;
        g.fillStyle = css(SHADES[side].gap); g.fillRect(x - 0.5, y - 0.5, size + 1, size + 1); face(side, i, x, y, t.down, turn);
      }
      all = false; if (busy && seen) ask();
    };
    const ask = () => { id ||= requestAnimationFrame(frame); }; wake = ask;
    const remeasure = () => { measure(); fit(); ask(); }, ro = new ResizeObserver(remeasure); ro.observe(c); ro.observe(document.querySelector(".tour")!); remeasure();
    const io = new IntersectionObserver(([e]) => { seen = e!.isIntersecting; if (seen) { all = true; ask(); } }); io.observe(c);
    const hit = (e: MouseEvent) => { if (!(e.target as Element).closest(".window, footer, a, button")) splash(e.clientX, e.clientY); };
    addEventListener("click", hit); addEventListener("scroll", ask, { passive: true });
    return () => { cancelAnimationFrame(id); ro.disconnect(); io.disconnect(); removeEventListener("click", hit); removeEventListener("scroll", ask); };
  }, []);
  return <canvas ref={ref} className="size-full" />;
}

export const Backdrop = () => <div className="behind" aria-hidden><div className="backdrop"><Tiles /></div></div>;
