import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { outfits, options, unpackAvatar } from "@jamful/avatar";
import { Logo } from "@x/components/ui";
import { useOwnAvatar } from "@x/lib/hooks";
import { Buddy } from "./buddy";
import { demo, tour, type Step } from "./browser";
import { Demo } from "./demo";
import { Backdrop, rests } from "./backdrop";
import "./style.css";

const Add = () => <a className="key" data-tone="grey" href="#top" onClick={(e) => e.preventDefault()}>Add to Chrome</a>;
const useYou = () => { const p = useOwnAvatar(); return useMemo(() => (p ? unpackAvatar(p)! : outfits.Wizard!), [p]); };

const CHAPTERS: { step: Step; title: string; text: string }[] = [
  { step: "random", title: "Bored? Hit the big button.", text: "Every press drops you into another game, picked by hand." },
  { step: "save", title: "Ooh, a keeper.", text: "Save it and find it again next time." },
  { step: "show", title: "Show off your good taste.", text: "Star a game and it goes on your own page, for anyone to find." },
  { step: "friends", title: "Gus is already playing.", text: "See what your friends are on, and jump into the same game." },
  { step: "squad", title: "Nobody picks. Everybody goes.", text: "Squad up with four friends. Once you're all ready, you land in the same random game." },
  { step: "avatar", title: "Come as a wizard. Or a pumpkin.", text: `${options.head.length - 1} hats and ${options.hand.length - 1} things to hold, pizza included. Go on, make yours.` },
];

const narrow = matchMedia("(max-width: 859px)"), still = matchMedia("(prefers-reduced-motion: reduce)");
// Every browser on an iPhone or iPad.
const ios = CSS.supports("-webkit-touch-callout", "none");
/** An iPhone decides where a swipe will end as the finger lifts, so the stops have to be there already. With these in between, a page that always rests on a stop can still rest anywhere, but a swipe can't pass a chapter. */
function Rungs() {
  const [n, setN] = useState(0);
  useEffect(() => { const ro = new ResizeObserver(() => setN(narrow.matches ? Math.floor((document.documentElement.scrollHeight - innerHeight) / 12) : 0)); ro.observe(document.querySelector(".tour")!); return () => ro.disconnect(); }, []);
  return <div className="rungs" aria-hidden>{Array.from({ length: n }, (_, i) => <i key={i} />)}</div>;
}
/** Scrolling is free, but in a narrow window, where words go behind the widget, one push can't coast past a chapter: it is caught there for a moment, and the next push goes on. */
function useCatch() {
  useEffect(() => {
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

/** Where the page has scrolled to: how far the window has moved over, and the chapter beside it. */
function useStory() {
  const track = useRef<HTMLDivElement>(null), stage = useRef<HTMLDivElement>(null), texts = useRef<(HTMLElement | null)[]>([]);
  const [step, setStep] = useState<Step>("top");
  useEffect(() => {
    let id = 0;
    const read = () => {
      id = 0;
      const vh = innerHeight, top = parseFloat(getComputedStyle(stage.current!).top) || 0, gone = top - track.current!.getBoundingClientRect().top, p = Math.max(0, Math.min(1, gone / (vh * 0.42)));
      stage.current!.style.setProperty("--p", (p * p * (3 - 2 * p)).toFixed(4));
      const small = innerWidth < 860, line = vh * (small ? 0.8 : 0.5); let now: Step = "top";
      if (p > 0.5) { let best = Infinity; texts.current.forEach((el, i) => { const r = el!.getBoundingClientRect(), d = Math.abs(r.top + r.height / 2 - line); if (d < best) { best = d; now = CHAPTERS[i]!.step; } }); }
      setStep(now);
      stage.current!.style.setProperty("--zoom", small ? "1" : Math.min(1, (vh - 96) / 640).toFixed(3));
    };
    const ask = () => { id ||= requestAnimationFrame(read); };
    read(); addEventListener("scroll", ask, { passive: true }); addEventListener("resize", ask);
    return () => { cancelAnimationFrame(id); removeEventListener("scroll", ask); removeEventListener("resize", ask); };
  }, []);
  // Chapters that are only passed by do nothing.
  const first = useRef(true);
  useEffect(() => { if (first.current) { first.current = false; return; } tour.stop(); const t = setTimeout(() => tour.enter(step), 220); return () => clearTimeout(t); }, [step]);
  return { track, stage, texts, step };
}

function Page() {
  const you = useYou(), { track, stage, texts, step } = useStory(); useCatch();
  return (
    <>
      {ios ? <Rungs /> : null}
      <div id="top" className="tour" data-step={step}>
        <Backdrop />
        <nav className="wide top"><span className="flex items-center gap-3 font-display text-[22px] font-bold"><Logo size={28} />Jamful</span><Add /></nav>
        <h1 className="wide title">Discover amazing games <small>(with the Jamful browser extension)</small></h1>
        <main ref={track} className="wide track">
          <div ref={stage} className="stagehand">
            <Buddy look={you} pose="sit" size={188} className="ledge" label="Avatar" onPress={() => demo.go({ page: "avatar" })} />
            <Demo step={step} />
          </div>
          <div className="chapters">{CHAPTERS.map((c, i) => <section key={c.step} data-on={step === c.step}><div ref={(el) => void (texts.current[i] = el)}>
            <h2 className="title">{c.step === "friends" ? <><span className="relative inline-block">Gus<Buddy look="Knight" pose="sit" size={150} className="onword" /></span> is already playing.</> : c.title}</h2><p>{c.text}</p></div></section>)}</div>
        </main>
      </div>
      <footer className="end">
        <Buddy look="Jumper" hang pose="stretch" size={230} className="seam" delay={2} />
        <div className="wide"><h2 className="title">Go find something weird.</h2><p>No account needed.</p><Add /></div>
        <div className="floor"><Buddy look={you} size={260} pose="wave" /></div>
        <nav className="links"><a href="#top">Privacy</a><a href="#top">Terms</a><a href="#top">GitHub</a></nav>
      </footer>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<Page />);
