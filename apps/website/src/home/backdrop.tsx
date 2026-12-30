import { useEffect, useRef } from "react";
import type { Step } from "./games";

const COLORS: Record<Step, string> = { top: "#f5a524", random: "#a893ff", save: "#56cf98", show: "#ff8fb8", friends: "#6cc4ff", squad: "#ff9166", avatar: "#ffd43d" };
const STEPS = Object.keys(COLORS) as Step[];

type Three = [number, number, number];
const rgb = (h: string): Three => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16)) as Three;
const mix = (a: Three, b: Three, k: number): Three => a.map((v, i) => v + (b[i]! - v) * k) as Three;
const css = (c: Three) => `rgb(${c.map(Math.round).join()})`;

// Mixed as lightness, strength and hue: straight from blue to orange would go through grey.
const lch = (h: string): Three => {
  const [r, g, b] = rgb(h).map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)) as Three;
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b), m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b), s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  const x = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, y = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(x, y), (Math.atan2(y, x) * 180) / Math.PI];
};
const LCH = STEPS.map((s) => lch(COLORS[s]));
const blend = (a: Three, b: Three, k: number) => { const turn = ((b[2] - a[2] + 540) % 360) - 180, [l, c] = mix(a, b, k); return `oklch(${l.toFixed(4)} ${(c * (1 - 0.8 * k * (1 - k))).toFixed(4)} ${(a[2] + turn * k).toFixed(2)})`; };

/** The buttons at the top. Muted, and the same everywhere: words go over them. */
const TOP = rgb(COLORS.top), LIGHT: Three = [255, 255, 255], M = 0.35;
const deep = (k: number): Three => { const m = Math.max(...TOP); return TOP.map((v) => v * (1 - k) - (m - v) * k * 0.35) as Three; };
const FACE = { top: TOP, alt: mix(TOP, LIGHT, 0.08 * M), low: deep(0.025 * M), gap: deep(0.065 * M), edge: deep(0.13 * M), shine: mix(TOP, LIGHT, 0.26 * M), mark: deep(0.12 * M) };

// Drawn on a 24 by 24 square.
const dot = (x: number, y: number, r = 2.5) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${r * 2} 0a${r} ${r} 0 1 0 ${-r * 2} 0Z`;
const MARKS = Object.values({
  pad: "M9 3.5a1.5 1.5 0 0 1 1.5-1.5h3a1.5 1.5 0 0 1 1.5 1.5V9h5.5a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5H15v5.5a1.5 1.5 0 0 1-1.5 1.5h-3A1.5 1.5 0 0 1 9 20.500V15H3.500A1.500 1.500 0 0 1 2 13.500v-3A1.500 1.500 0 0 1 3.500 9H9Z",
  dice: dot(6, 6) + dot(18, 6) + dot(12, 12) + dot(6, 18) + dot(18, 18),
  star: "M12 1.800l3.100 6.400 7 1-5.100 4.900 1.300 7L12 17.700l-6.300 3.400 1.300-7L1.900 9.200l7-1Z",
  play: "M6 4.200c0-1.600 1.700-2.500 3-1.700l12 7.800c1.200.8 1.200 2.600 0 3.400L9 21.500c-1.300.8-3-.1-3-1.700Z",
  heart: "M12 21C5 16 2 12.500 2 8.500A5.500 5.500 0 0 1 12 5.300 5.500 5.500 0 0 1 22 8.500C22 12.500 19 16 12 21Z",
});
const rand = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };

/** Where the page rests for each chapter. Measured only when the page changes size: doing it on every frame costs Safari half its speed. */
export let rests = [0];
const measure = () => { const small = innerWidth < 860; rests = [0, ...[...document.querySelectorAll<HTMLElement>(".chapters section > div")].map((e) => { const b = e.getBoundingClientRect(); return scrollY + (small ? b.top - parseFloat(getComputedStyle(e).scrollMarginTop) : b.top + b.height / 2 - innerHeight / 2); })]; };
/** How far the page is from one chapter to the next: 2.5 is halfway from the second to the third. */
const place = () => { const y = scrollY, i = Math.max(0, rests.findLastIndex((r) => r <= y + 1)), next = rests[i + 1]; return next === undefined ? i : i + Math.max(0, (y - rests[i]!) / (next - rests[i]!)); };

/** A plain colour for each chapter, blending into the next with the scroll. The buttons are only at the top, so that nothing moves behind the chapters. */
export function Backdrop() {
  const sheet = useRef<HTMLDivElement>(null), canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const marks = MARKS.map((d) => new Path2D(d));
    const el = sheet.current!, c = canvas.current!, g = c.getContext("2d")!; let W = 0, H = 0, size = 0, cols = 0, x0 = 0, id = 0, last = 0, shown = 1, downs: number[] = [], taps: { x: number; y: number; t: number }[] = [];
    const button = (i: number, x: number, y: number, down: number) => {
      const n = 39 + i, r = rand(n), a = size - 7, e = 6 * (1 - down), top = 3.5 + 5 * down;
      g.save(); g.translate(x + 3.5, y);
      g.fillStyle = css(FACE.edge); g.beginPath(); g.roundRect(0, top, a, a - 5 * down, 17); g.fill();
      g.fillStyle = css(FACE.shine); g.beginPath(); g.roundRect(0, top, a, a - e - 5 * down, 17); g.fill();
      g.fillStyle = css(down > 0.03 ? mix(FACE.top, FACE.low, down) : r < 0.16 ? FACE.alt : r > 0.86 ? FACE.low : FACE.top); g.beginPath(); g.roundRect(0, top + 1.6 * (1 - down), a, a - e - 5 * down - 1.6 * (1 - down), 17); g.fill();
      if (rand(n * 3.7) < 0.12) { const m = marks[Math.floor(rand(n * 9.1) * marks.length)]!, z = size / 52; g.translate(a / 2 - 12 * z, top + (a - e - 5 * down) / 2 - 12 * z); g.scale(z, z); g.fillStyle = css(FACE.shine); g.globalAlpha = 0.7; g.translate(0, 1.1); g.fill(m); g.translate(0, -1.1); g.globalAlpha = 1; g.fillStyle = css(FACE.mark); g.fill(m); }
      g.restore();
    };
    // Only while a tap runs through them.
    const frame = (ms: number) => {
      id = 0; const dt = Math.min(0.05, (ms - last) / 1000 || 0.016), b = c.getBoundingClientRect(); last = ms; taps = taps.filter((s) => ms - s.t < 1500); let busy = taps.length > 0;
      g.fillStyle = css(FACE.gap); g.fillRect(0, 0, W, H);
      for (let i = 0; i < downs.length; i++) {
        const x = x0 + (i % cols) * size, y = Math.floor(i / cols) * size, hit = taps.some((s) => { const far = Math.hypot(x + size / 2 - s.x + b.left, y + size / 2 - s.y + b.top) - (ms - s.t) * 0.95; return far < 0 && far > -90; });
        let d = downs[i]!; d += ((hit ? 1 : 0) - d) * (1 - Math.exp(-(hit ? 26 : 7) * dt)); if (d < 0.004) d = 0; if (d) busy = true; downs[i] = d; button(i, x, y, d);
      }
      if (busy && shown) ask();
    };
    const ask = () => { id ||= requestAnimationFrame(frame); };
    const fit = () => {
      const w = c.clientWidth, h = c.clientHeight; if (w === W && h === H) return;
      const d = Math.min(2, devicePixelRatio); W = w; H = h; size = w < 860 ? 62 : 92; cols = Math.ceil(w / size) + 1; x0 = (w - cols * size) / 2; downs = Array(cols * (Math.ceil(h / size) + 1)).fill(0);
      c.width = w * d; c.height = h * d; g.setTransform(d, 0, 0, d, 0, 0); ask();
    };
    const color = () => {
      const at = place(), i = Math.floor(at), k = Math.min(1, Math.max(0, (at - i - 0.15) / 0.65));
      el.style.backgroundColor = blend(LCH[i]!, LCH[Math.min(i + 1, LCH.length - 1)]!, k * k * (3 - 2 * k));
      shown = Math.max(0, 1 - at / 0.4); c.style.opacity = String(shown); c.style.visibility = shown ? "" : "hidden";
    };
    const ro = new ResizeObserver(() => { measure(); fit(); color(); }); ro.observe(c); ro.observe(document.querySelector(".tour")!); measure(); fit(); color();
    const tap = (e: MouseEvent) => { if (shown < 0.5 || (e.target as Element).closest(".window, footer, a, button")) return; taps = [...taps.slice(-3), { x: e.clientX, y: e.clientY, t: performance.now() }]; ask(); };
    addEventListener("click", tap); addEventListener("scroll", color, { passive: true });
    return () => { cancelAnimationFrame(id); ro.disconnect(); removeEventListener("click", tap); removeEventListener("scroll", color); };
  }, []);
  return <div className="behind" aria-hidden><div ref={sheet} className="backdrop"><canvas ref={canvas} className="size-full" /></div></div>;
}
