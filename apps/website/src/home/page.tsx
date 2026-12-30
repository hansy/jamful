/** The homepage. The words are there from the server; the popup and the avatars come once the page has loaded. */
import { useEffect, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { options } from "@jamful/avatar";
import { PRODUCT_METADATA } from "@jamful/shared";

import { Logo } from "#/components/ui";
import { useListing, type Listing } from "#/lib/device";
import { Backdrop } from "./backdrop";
import { ground, hasClip } from "./covers";
import { FIRST, type Step } from "./games";
import { Rungs, useCatch } from "./scroll";

type Live = typeof import("./live") | null;
/** The extension's popup, the pretend browser and the avatars. Never on the server, which has no window. */
function useLive() {
  const [live, setLive] = useState<Live>(null);
  useEffect(() => {
    if (!import.meta.env.SSR) import("./live").then((m) => setLive(m), () => undefined);
  }, []);
  return live;
}

/** On a phone there is nothing to install. */
const Add = ({ listing, named }: { listing: Listing | null; named?: boolean }) =>
  listing ? <a className="key" data-tone="grey" href={listing.href} target="_blank" rel="noopener noreferrer">{named ? `Add Jamful to ${listing.browser}` : listing.label}</a> : null;

const CHAPTERS: { step: Step; title: string; text: string }[] = [
  { step: "random", title: "Bored? Hit the big button.", text: "Every press drops you into another game, picked by hand." },
  { step: "save", title: "Ooh, a keeper.", text: "Save it and find it again next time." },
  { step: "show", title: "Show off your good taste.", text: "Star a game and it goes on your own page, for anyone to find." },
  { step: "friends", title: "Gus is already playing.", text: "See what your friends are on, and jump into the same game." },
  { step: "squad", title: "Nobody picks. Everybody goes.", text: "Squad up with four friends. Once you're all ready, you land in the same random game." },
  { step: "avatar", title: "Come as a wizard. Or a pumpkin.", text: `${options.head.length - 1} hats and ${options.hand.length - 1} things to hold, pizza included. Go on, make yours.` },
];

/** Where the page has scrolled to: how far the window has moved over, and the chapter beside it. */
function useStory(live: Live) {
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
  useEffect(() => { if (!live || (first.current && step === "top")) return; first.current = false; live.tour.stop(); const t = setTimeout(() => live.tour.enter(step), 220); return () => clearTimeout(t); }, [step, live]);
  return { track, stage, texts, step };
}

/** What the window looks like until it can be used. */
const Waiting = () => (
  <div className="window" aria-hidden>
    <div className="bar"><span className="flex gap-2"><i /><i /><i /></span><div className="address"><b>opengame.io</b><span>/{FIRST[2]}</span></div><span className="pin"><Logo size={24} /></span></div>
    <div className="page" style={{ background: ground(FIRST[0]) }}>{hasClip(FIRST[0]) ? null : <b className="name">{FIRST[1]}</b>}</div>
  </div>
);

export function Homepage() {
  const live = useLive(), { track, stage, texts, step } = useStory(live), listing = useListing(); useCatch();
  return (
    <>
      <Rungs />
      <div id="top" className="tour" data-step={step}>
        <Backdrop />
        <nav className="wide top"><span className="flex items-center gap-3 font-display text-[22px] font-bold"><Logo size={28} />Jamful</span><Add listing={listing} /></nav>
        <h1 className="wide title">Discover amazing games <small>(with the Jamful browser extension)</small></h1>
        <main ref={track} className="wide track">
          <div ref={stage} className="stagehand">{live ? <live.Stage step={step} /> : <Waiting />}</div>
          <div className="chapters">{CHAPTERS.map((c, i) => <section key={c.step} data-on={step === c.step}><div ref={(el) => void (texts.current[i] = el)}>
            <h2 className="title">{c.step === "friends" ? <><span className="relative inline-block">Gus{live ? <live.Gus /> : null}</span> is already playing.</> : c.title}</h2><p>{c.text}</p></div></section>)}</div>
        </main>
      </div>
      <footer className="end">
        {live ? <live.Hanging /> : null}
        <div className="wide"><h2 className="title">Go find something weird.</h2><Add listing={listing} named /></div>
        <div className="floor">{live ? <live.You /> : null}</div>
        {/* Whole page loads: this page's styles and pretend browser must not stay behind. */}
        <nav className="links" aria-label="Footer"><Link to="/privacy" reloadDocument>Privacy</Link><Link to="/tos" reloadDocument>Terms</Link><a href={PRODUCT_METADATA.repositoryUrl}>GitHub</a></nav>
      </footer>
    </>
  );
}
