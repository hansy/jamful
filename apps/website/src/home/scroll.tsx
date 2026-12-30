import { useEffect, useState } from "react";
import { rests } from "./backdrop";

/** Every browser on an iPhone or iPad. */
const onIos = () => CSS.supports("-webkit-touch-callout", "none");

/** An iPhone decides where a swipe will end as the finger lifts, so the stops have to be there already. With these in between, a page that always rests on a stop can still rest anywhere, but a swipe can't pass a chapter. */
export function Rungs() {
  const [n, setN] = useState(0);
  useEffect(() => { if (!onIos()) return; const narrow = matchMedia("(max-width: 859px)"); const ro = new ResizeObserver(() => setN(narrow.matches ? Math.floor((document.documentElement.scrollHeight - innerHeight) / 12) : 0)); ro.observe(document.querySelector(".tour")!); return () => ro.disconnect(); }, []);
  return n ? <div className="rungs" aria-hidden>{Array.from({ length: n }, (_, i) => <i key={i} />)}</div> : null;
}
/** Scrolling is free, but in a narrow window, where words go behind the widget, one push can't coast past a chapter: it is caught there for a moment, and the next push goes on. */
export function useCatch() {
  useEffect(() => {
    const narrow = matchMedia("(max-width: 859px)"), still = matchMedia("(prefers-reduced-motion: reduce)"), ios = onIos();
    const root = document.documentElement, off = new AbortController(), o = { passive: true, signal: off.signal };

    // Fingers, except on an iPhone: the browser's own stops (style.css) are only there while the page is moving fast.
    let touching = false, from = 0, t0 = 0, idle = 0;
    const stops = (on: boolean) => { if (on) root.dataset.fast = ""; else delete root.dataset.fast; };
    const later = (ms: number) => { clearTimeout(idle); idle = window.setTimeout(() => stops(false), ms); };
    addEventListener("touchstart", () => { touching = true; from = scrollY; t0 = performance.now(); }, o);
    for (const end of ["touchend", "touchcancel"] as const) addEventListener(end, (e) => { touching = e.touches.length > 0; if ("fast" in root.dataset) later(250); }, o);
    addEventListener("scroll", () => {
      const now = performance.now(), dt = now - t0;
      if (ios) return;
      if (touching && narrow.matches && dt >= 12) { if (Math.abs(scrollY - from) / dt > 1.1) { stops(true); later(70); } from = scrollY; t0 = now; }
      else if (!touching && "fast" in root.dataset) later(250);
    }, o);

    // Wheels and trackpads.
    let id = 0, last = 0, size = 0, way = 0, grew = 0, low = 0, began = 0, held = false, fell = false, more = false, caught = 0, over = 0, drive = false, driven = 0, dip = 0, even = 0, rose = false, seen = 0, aim = 0, recent: [number, number][] = [];
    // Browsers let a page refuse only the first step of a push. After that the way to stop it is to have nothing to scroll.
    const lock = (on: boolean) => { root.style.overflowY = on ? "hidden" : ""; };
    const done = () => { held = false; lock(false); size = 0; recent = []; aim = began = low = seen = scrollY; };
    const glide = (to: number) => {
      const from = scrollY, start = performance.now(), ms = still.matches ? 1 : 260;
      const frame = (t: number) => { const k = Math.min(1, Math.max(0, (t - start) / ms)); scrollTo(0, from + (to - from) * (1 - (1 - k) ** 3)); id = k < 1 ? requestAnimationFrame(frame) : 0; };
      cancelAnimationFrame(id); id = requestAnimationFrame(frame);
    };
    addEventListener("wheel", (e) => {
      if (!narrow.matches || e.ctrlKey || !e.deltaY || Math.abs(e.deltaX) > Math.abs(e.deltaY) || (e.target as Element).closest(".whole, .popup[data-all=true], .page:has(.profile, .library)")) return;
      const was = seen, y0 = scrollY; seen = y0;
      const now = e.timeStamp, d = Math.abs(e.deltaY) * (e.deltaMode ? 18 : 1), dir = Math.sign(e.deltaY), gap = now - last, turned = dir !== way;
      // What a trackpad sends after a push only gets smaller. A new push comes after a pause, turns round, or builds up again.
      const paused = turned || gap > 700 || (gap > 180 && d >= size);
      if (d < size * 0.95) fell = true;
      grew = !paused && d >= 3 && (d > size || (d === size && d >= 30)) ? grew + 1 : 0;
      if (!grew) { low = scrollY; dip = d; rose = false; }
      // A finger is never quite even, so it has to build up by a good bit.
      const builds = grew > 1 && !rose && d > dip * 1.4 + 2, fresh = paused || builds; if (builds) rose = true;
      if (fresh) began = low;
      last = now; size = d; way = dir;
      recent = [...recent.filter(([t]) => !turned && now - t < 240), [now, d]];
      // Measured over time, since a busy browser joins small steps into one.
      const sum = (from: number, to: number) => recent.reduce((all, [t, v]) => (now - t >= from && now - t < to ? all + v : all), 0), latest = sum(0, 120), before = sum(120, 240);
      if (held) {
        even = now - caught > 300 && latest >= 20 && latest > before * 0.92 ? even + 1 : 0;
        // The rest of the push that was caught is dropped. A new one goes on as soon as the page is there, and so does a finger that never let go.
        if (paused || (builds && fell) || even > 9) more = true;
        clearTimeout(over);
        if (!turned && (id || !more)) { over = window.setTimeout(done, 220); if (e.cancelable) e.preventDefault(); return; }
        held = false; lock(false); recent = [[now, d]]; aim = began = seen = scrollY; cancelAnimationFrame(id); id = 0;
        drive = true; driven = scrollY;
      } else if (paused) drive = false;
      // A push that began while there was nothing to scroll moves nothing by itself.
      if (drive) { if (Math.abs(scrollY - driven) > 1) drive = false; else { if (e.cancelable) e.preventDefault(); scrollBy(0, d * dir); driven = scrollY; } }
      aim = Math.max(0, Math.min(root.scrollHeight - innerHeight, drive ? scrollY : (gap < 200 && !turned ? aim : scrollY) + d * dir));
      // Fast, or coasting with enough left to put the words behind the widget. A slow drag or a notch at a time is free.
      if (recent.length < 2 || !((recent.length > 2 && latest >= 9 && latest < before * 0.8) || sum(0, 150) >= 70)) return;
      // It takes a step or two to stop what can't be refused.
      const ahead = aim + (e.cancelable ? 0 : d * dir * 2);
      // Not one the push all but began on, or it would feel stuck.
      // Counted from where the page was a step ago: it may be past one already.
      const y = paused || drive ? y0 : was, stop = dir > 0 ? rests.find((r) => r > y - 3 && r > began + 60) : rests.findLast((r) => r < y + 3 && r < began - 60);
      if (stop === undefined || (dir > 0 ? ahead <= stop - 4 : ahead >= stop + 4)) return;
      if (e.cancelable) e.preventDefault();
      held = true; fell = more = drive = false; grew = even = 0; caught = now; lock(true); glide(stop);
      clearTimeout(over); over = window.setTimeout(done, 300);
    }, { passive: false, signal: off.signal });
    return () => { off.abort(); clearTimeout(idle); clearTimeout(over); cancelAnimationFrame(id); stops(false); lock(false); };
  }, []);
}

