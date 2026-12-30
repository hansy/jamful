import { useEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import { outfits, options, unpackAvatar } from "@jamful/avatar";
import { Logo } from "@x/components/ui";
import { useOwnAvatar } from "@x/lib/hooks";
import { Buddy } from "./buddy";
import { demo, tour, type Step } from "./browser";
import { Demo } from "./demo";
import { Backdrop } from "./backdrop";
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
/** The stops in style.css are made for fingers. In a narrow window, one turn of a wheel or push on a trackpad goes one stop. */
function useWheelStops() {
  useEffect(() => {
    const root = document.documentElement; let id = 0, last = 0, size = 0, way = 0, done = 0, grew = 0;
    const stops = () => { const max = root.scrollHeight - innerHeight; return [0, ...[...document.querySelectorAll(".chapters section > div, .end")].map((e) => Math.min(max, Math.round(e.getBoundingClientRect().top + scrollY - parseFloat(getComputedStyle(e).scrollMarginTop))))]; };
    const go = (to: number) => {
      const from = scrollY, t0 = performance.now(), ms = still.matches ? 1 : 900; root.style.scrollSnapType = "none";
      const frame = (t: number) => { const k = Math.min(1, Math.max(0, (t - t0) / ms)); scrollTo(0, from + (to - from) * (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2)); if (k < 1) id = requestAnimationFrame(frame); else { id = 0; done = t; root.style.scrollSnapType = ""; } };
      id = requestAnimationFrame(frame);
    };
    const on = (e: WheelEvent) => {
      if (!narrow.matches || e.ctrlKey || Math.abs(e.deltaX) > Math.abs(e.deltaY) || !e.deltaY || (e.target as Element).closest(".whole, .popup[data-all=true], .page:has(.profile, .library)")) return;
      const now = e.timeStamp, d = Math.abs(e.deltaY), dir = Math.sign(e.deltaY), all = stops(), end = all.at(-1)!;
      if (dir > 0 && scrollY >= end - 2) return;
      e.preventDefault();
      // What a trackpad sends after a push only gets smaller. A new one comes after a pause, turns round, or builds up again (one bigger number can be two that were joined while the page was busy).
      grew = dir === way && d >= size ? grew + 1 : 0;
      const fresh = (now - last > 180 && d >= size) || now - last > 700 || dir !== way || (now - done > 100 && grew > 1 && d >= 30);
      last = now; size = d; way = dir; if (id || !fresh) return; grew = 0;
      const to = dir > 0 ? all.find((y) => y > scrollY + 4) : all.findLast((y) => y < scrollY - 4); if (to != null) go(to);
    };
    addEventListener("wheel", on, { passive: false }); return () => { cancelAnimationFrame(id); removeEventListener("wheel", on); };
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
  const you = useYou(), { track, stage, texts, step } = useStory(); useWheelStops();
  return (
    <>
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
