import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { options, outfits, unpackAvatar, packAvatar, type Avatar } from "@jamful/avatar";
import { shuffle } from "@jamful/avatar/collection";
import { renderer, rig, type Reaction } from "@jamful/avatar/engine";
import { App as Popup } from "~extension/components/popup/app";
import { findStart } from "~extension/components/popup/start";
import { Button, Dice, Logo } from "~extension/components/ui";
import { useLikes, useOwnAvatar } from "~extension/lib/hooks";
import { setAvatar } from "~extension/lib/client";
import { Wardrobe, type Tab } from "~extension/entrypoints/avatar/wardrobe";
import Library from "~extension/entrypoints/library/App";
import { after, demo, GAMES, keep, kept, TARGET, tour } from "./browser";
import { ground, hasClip, srcOf, still } from "./covers";
import type { GameId, Step } from "./games";
import { Buddy, mouse } from "./buddy";

export { tour };
const useView = () => useSyncExternalStore(demo.subscribe, demo.view);
// The popup's sheets stay inside it here.
const modal = HTMLDialogElement.prototype.showModal;
HTMLDialogElement.prototype.showModal = function () { if (!this.closest(".popup")) return modal.call(this); this.show(); const esc = (e: KeyboardEvent) => { if (!this.isConnected || !this.open) removeEventListener("keydown", esc); else if (e.key === "Escape" && !this.contains(e.target as Node)) this.dispatchEvent(new Event("cancel", { cancelable: true })); }; addEventListener("keydown", esc); };
const start = findStart();
const calm = matchMedia("(prefers-reduced-motion: reduce)"), small = matchMedia("(max-width: 859px)");
const useSmall = () => useSyncExternalStore((l) => (small.addEventListener("change", l), () => small.removeEventListener("change", l)), () => small.matches);
const youButton = () => document.querySelector<HTMLElement>('.popup [aria-label="Avatar studio"]');

const FOCUS: Partial<Record<Tab, [number, number]>> = { eyes: [1.6, -0.23], brows: [1.6, -0.31], hair: [1.2, -0.48], beard: [1.5, 0.05], mustache: [1.6, 0], glasses: [1.5, -0.21], face: [1.5, -0.13], pin: [1.2, -0.76], shirt: [1.25, 0.22], head: [1.15, -0.7], feet: [1.5, 0.87] };

function Studio({ onDone }: { onDone: () => void }) {
  const packed = useOwnAvatar();
  const [a, set] = useState<Avatar>(() => ({ ...unpackAvatar(packed)!, move: 0, idle: 0 }));
  const [preview, tryOn] = useState<Avatar | null>(null), [tab, select] = useState<Tab>("head");
  const box = useRef<HTMLDivElement>(null), stage = useRef<ReturnType<typeof renderer> | null>(null), react = useRef<Reaction | undefined>("spin");
  const angle = useRef(0.26), drag = useRef<number | null>(null), cam = useRef([0.8, -0.29]), pose = useRef<any>(null);
  const shown = preview ?? a, model = useMemo(() => rig(shown), [packAvatar(shown)]);
  useEffect(() => { if (pose.current) model.resume(pose.current); return () => { pose.current = model.pose(); model.dispose(); }; }, [model]);
  useLayoutEffect(() => { const s = (stage.current = renderer()); box.current!.append(s.canvas); s.canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%";
    // It comes over from the popup.
    const from = youButton()?.getBoundingClientRect(), to = box.current!.getBoundingClientRect();
    if (from && !calm.matches) s.canvas.animate([{ transform: `translate(${from.left + from.width / 2 - to.left - to.width / 2}px,${from.top + from.height / 2 - to.top - to.height / 2}px) scale(.16)` }, { offset: 0.55, transform: `translate(${(from.left - to.left) * 0.32}px,-90px) scale(.7)` }, { transform: "none" }], { duration: 760, easing: "cubic-bezier(.3,.8,.3,1)" });
    return () => { s.canvas.remove(); s.dispose(); }; }, []);
  useEffect(() => { let id = 0, last = performance.now(); const [z, o] = FOCUS[tab] ?? [0.8, -0.29];
    const frame = (ms: number) => { if (!box.current) return; const dt = (ms - last) / 1000; last = ms; if (react.current) { model.react(react.current); react.current = undefined; } const c = cam.current, k = 1 - Math.exp(-11 * dt); c[0]! += (z - c[0]!) * k; c[1]! += (o - c[1]!) * k; const el = box.current!, r = el.getBoundingClientRect(); model.update(dt, angle.current, calm.matches, mouse.on ? { x: Math.max(-1, Math.min(1, (mouse.x - r.left - r.width / 2) / 380)), y: Math.max(-1, Math.min(1, (r.top + r.height / 2 - mouse.y) / 300)) } : undefined); const d = Math.min(2, devicePixelRatio), fit = Math.min(1, el.clientWidth / el.clientHeight / 1.02); stage.current!.draw(model.world, Math.round(el.clientWidth * d), Math.round(el.clientHeight * d), c[0]! * fit, c[1]!); id = requestAnimationFrame(frame); };
    id = requestAnimationFrame(frame); return () => cancelAnimationFrame(id); }, [model, tab]);
  const change = (next: Avatar) => { tryOn(null); react.current = next.head !== a.head ? "head" : next.hand !== a.hand ? "hand" : next.feet !== a.feet ? "feet" : "change"; set(next); void setAvatar(packAvatar(next)); };
  return (
    <div className="studio absolute inset-0 bg-ground">
      <div className="stage relative rounded-card bg-[radial-gradient(circle_at_50%_52%,#55555f_0%,#33333a_45%,#1f1f23_85%)]">
        <div ref={box} className="absolute inset-0 z-10 cursor-grab touch-pan-y active:cursor-grabbing" onPointerDown={(e) => { drag.current = e.clientX; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove={(e) => { if (drag.current === null) return; angle.current += (e.clientX - drag.current) * 0.015; drag.current = e.clientX; }} onLostPointerCapture={() => (drag.current = null)} onDoubleClick={() => (react.current = "spin")} />
        <button type="button" className="absolute top-4 left-4 z-20 flex h-11 items-center gap-2 rounded-full bg-ground pr-[18px] pl-3.5 text-sm font-semibold" onClick={() => { change({ ...shuffle(a, "", []), move: 0, idle: 0 }); react.current = "spin"; }}><Dice size={18} /> Randomize</button>
      </div>
      <div className="wardrobe rise-late relative flex min-h-0 min-w-0 flex-col [&>*]:flex-1">
        <Wardrobe a={a} tab={tab} select={(t) => { tryOn(null); angle.current = ["back", "tail"].includes(t) ? 2.76 : 0.26; select(t); }} change={change} tryOn={tryOn} slide={(v) => { tryOn(null); set(v); void setAvatar(packAvatar(v)); }} />
        <Button variant="amber" className="absolute! top-0 right-0 flex-none!" onClick={onDone}>Done</Button>
      </div>
    </div>
  );
}

/** Opens over the page from your avatar, and closes into it. */
function Reveal({ open, children, from = youButton, full }: { open: boolean; children: React.ReactNode; from?: () => HTMLElement | null | undefined; full?: boolean }) {
  const [there, setThere] = useState(open), ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => { if (open) setThere(true); }, [open]);
  useLayoutEffect(() => { const el = ref.current; if (!el) return; const r = el.getBoundingClientRect(), y = from()?.getBoundingClientRect(); const z = r.width / el.offsetWidth || 1; const at = y ? `${(y.left + y.width / 2 - r.left) / z}px ${(y.top + y.height / 2 - r.top) / z}px` : "80% 80%"; const small = { clipPath: `circle(0px at ${at})` }, big = { clipPath: `circle(1500px at ${at})` }; const go = el.animate(open ? [small, big] : [big, small], { duration: calm.matches ? 1 : open ? 900 : 480, easing: open ? "cubic-bezier(.5,0,.2,1)" : "cubic-bezier(.3,0,.4,1)", fill: "both" }); if (!open) go.onfinish = () => setThere(false); return () => go.cancel(); }, [open, there]);
  return there ? <div ref={ref} className={`absolute inset-0 overflow-hidden ${full ? "whole" : ""}`}>{children}</div> : null;
}

/** Someone else's game, playing. */
function Clip({ id, paused }: { id: GameId; paused: boolean }) {
  const ref = useRef<HTMLVideoElement>(null), [seen, setSeen] = useState(true);
  useEffect(() => { const io = new IntersectionObserver((all) => setSeen(all.at(-1)!.isIntersecting)); io.observe(ref.current!); return () => io.disconnect(); }, []);
  useEffect(() => { const v = ref.current!; v.muted = true; if (paused || !seen || calm.matches) v.pause(); else void v.play().catch(() => undefined); }, [paused, seen]);
  return <video ref={ref} className="clip" src={`/clips/${id}.mp4`} poster={`/clips/${id}.jpg`} muted loop playsInline preload="auto" aria-label={`${GAMES[id].title} being played`} />;
}

/** jamful.social/u/you */
function Profile() {
  const likes = useLikes(), you = useOwnAvatar(), games = likes.filter((l) => l.curatedAt != null).sort((a, b) => b.curatedAt! - a.curatedAt!);
  return (
    <div className="profile absolute inset-0 overflow-y-auto bg-ground">
      <div className="flex items-center gap-4"><span className="face">{you ? <Buddy look={you} size={150} /> : null}</span><div><h3 className="font-display text-[26px] leading-8 font-bold">you</h3><div className="text-sm leading-5 text-muted">128 followers</div></div></div>
      <h4 className="mt-6 mb-3 font-display text-lg font-bold">Curated</h4>
      <div className="mine">{games.map((g) => <div key={g.id} className="landed"><img src={srcOf(g.cover)} alt="" /><b>{g.title}</b></div>)}</div>
    </div>
  );
}

/** Goes round the part of the popup a chapter is about. On phones only that part is there. */
function Ring({ step }: { step: Step }) {
  const ref = useRef<HTMLSpanElement>(null), box = useRef<number[] | null>(null);
  useEffect(() => {
    let id = 0, last = performance.now();
    const frame = (ms: number) => {
      id = requestAnimationFrame(frame);
      const el = ref.current!, pop = el.parentElement!, dt = Math.min(0.05, (ms - last) / 1000); last = ms;
      const hole = pop.parentElement!.getBoundingClientRect(); if (hole.bottom < 0 || hole.top > innerHeight) return;
      const p = pop.getBoundingClientRect(), z = p.width / pop.offsetWidth || 1, sheet = pop.querySelector("dialog[open]");
      if (small.matches) {
        // Only the part it is about, or all of it once something in it was opened.
        el.style.opacity = "0"; const all = !!sheet || !!pop.querySelector('header [aria-label="Back"]'), whole = pop.offsetHeight, max = pop.closest<HTMLElement>(".window")!.offsetHeight + 8;
        pop.dataset.all = String(all); pop.style.setProperty("--all", `${Math.min(572, max)}px`);
        const [a, b] = all ? [0, Math.min(572, max)] : step === "random" || step === "squad" ? [whole - 178, whole] : step === "friends" ? [140, 352] : [pop.querySelector(".toast") ? 0 : 54, 146];
        const k = calm.matches || !box.current ? 1 : 1 - Math.exp(-11 * dt), v = (box.current ??= [a, b - a]); v[0]! += (a - v[0]!) * k; v[1]! += (b - a - v[1]!) * k;
        pop.style.setProperty("--pan", `${-v[0]!.toFixed(1)}px`); pop.parentElement!.style.height = `${v[1]!.toFixed(1)}px`; return;
      }
      pop.parentElement!.style.height = "";
      const target = sheet ? null : TARGET[step]();
      el.style.opacity = target ? "1" : "0";
      if (target) {
        const r = target.getBoundingClientRect(), g = step === "squad" ? 0 : step === "friends" ? -2 : 5, w = [Math.max(5, (r.left - p.left) / z - g), (r.top - p.top) / z - g, 0, r.height / z + g * 2]; if (step === "squad") { w[1]! -= 20; w[3]! += 24; } w[2] = Math.min(pop.offsetWidth - 5 - w[0]!, (r.right - p.left) / z + g - w[0]!);
        const k = calm.matches ? 1 : 1 - Math.exp(-13 * dt), b = (box.current ??= w); w.forEach((v, i) => (b[i]! += (v - b[i]!) * k));
        el.style.transform = `translate(${b[0]}px,${b[1]}px)`; el.style.width = `${b[2]}px`; el.style.height = `${b[3]}px`;
      } else box.current = null;
    };
    id = requestAnimationFrame(frame); return () => cancelAnimationFrame(id);
  }, [step]);
  return <span ref={ref} className="ring-on" aria-hidden />;
}

const wear = (head: string, hand: string) => ({ head: options.head.indexOf(head), hand: options.hand.indexOf(hand), offhand: 0 });
const LOOKS: Partial<Avatar>[] = [{}, wear("Pumpkin", "Pizza"), wear("Astronaut", "Flag"), wear("Chef", "Frying pan"), wear("Viking", "Axe"), wear("Frog", "Umbrella")];
/** On phones, instead of the popup: you, trying things on. */
function TryOn() {
  const packed = useOwnAvatar()!, you = useMemo(() => unpackAvatar(packed)!, [packed]), [n, set] = useState(0), was = useRef(packed);
  useEffect(() => { if (n >= LOOKS.length || calm.matches || packed !== was.current) return; const t = setTimeout(() => set(n + 1), n ? 1300 : 900); return () => clearTimeout(t); }, [n, packed]);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { if (!calm.matches) box.current!.animate([{ transform: "scale(.92, 1.07)" }, { transform: "none" }], { duration: 380, easing: "cubic-bezier(.2,1.4,.35,1)" }); }, [n, packed]);
  const own = n === 0 || n >= LOOKS.length || packed !== was.current;
  return (
    <div className="you absolute inset-0">
      <div ref={box} className="you-in"><Buddy look={own ? you : { ...you, ...LOOKS[n]! }} size={360} pose="wave" label="Avatar" onPress={() => demo.go({ page: "avatar" })} /></div>
      <div className="you-do"><Button variant="raised" onClick={() => { set(9); void setAvatar(packAvatar({ ...shuffle(you, "", []), move: 0, idle: 0 })); }}><Dice size={18} /> Randomize</Button><Button variant="amber" onClick={() => demo.go({ page: "avatar" })}>Avatar studio</Button></div>
    </div>
  );
}

const ADDRESS = { avatar: "Jamful", games: "Jamful", profile: "jamful.social/u/you" };
function Demo({ step }: { step: Step }) {
  const view = useView(), you = useOwnAvatar(), [open, setOpen] = useState(false), phone = useSmall(), [met, setMet] = useState(() => kept("jamful:met") != null);
  useEffect(() => { if (view.page === "avatar") { setMet(true); keep("jamful:met", "1"); } }, [view.page]);
  const url = view.page === "game" ? GAMES[view.game].url.slice(8) : ADDRESS[view.page], cut = url.indexOf("/");
  // Closed at first: the page is a game, and then Jamful opens over it.
  const waiting = useRef(true), pin = useRef<HTMLButtonElement>(null);
  const show = () => { if (!waiting.current) return; waiting.current = false; setOpen(true); if (!calm.matches) pin.current?.animate([{ scale: "1" }, { scale: "0.8" }, { scale: "1.12" }, { scale: "1" }], { duration: 420, easing: "ease-out" }); };
  useEffect(() => { let t = 0; const go = () => { const nav = performance.getEntriesByType("navigation")[0] as PerformanceNavigationTiming | undefined; t = window.setTimeout(show, Math.max(250, 1000 - (performance.now() - (nav?.loadEventStart || performance.now())))); }; if (document.readyState === "complete") go(); else addEventListener("load", go, { once: true }); return () => { clearTimeout(t); removeEventListener("load", go); }; }, []);
  useEffect(() => { if (step === "top") return; waiting.current = false; setOpen(true); }, [step]);
  // A new game is felt all around.
  const game = useRef(view.game), under = useRef(view.game);
  useEffect(() => { new Image().src = still(after(view.game)); if (game.current === view.game) return; under.current = game.current; game.current = view.game; }, [view.game]);
  // Beside a chapter there is only room for one of them.
  const tucked = view.page === "avatar" && step !== "top";
  const shown = open && !tucked && !(phone && (step === "avatar" || view.page !== "game"));
  const press = () => { waiting.current = false; if (phone && view.page !== "game") { demo.go({ page: "game" }); setOpen(true); } else setOpen(!open); };
  return (
    <div id="demo" className="window" data-page={view.page} data-tucked={tucked} onPointerDownCapture={tour.stop} onClickCapture={(e) => { if ((e.target as Element).closest("a[href^=http]")) e.preventDefault(); }}>
      <div className="bar">
        <span className="flex gap-2" aria-hidden><i /><i /><i /></span>
        <div className="address"><b>{cut < 0 ? url : url.slice(0, cut)}</b><span>{cut < 0 ? "" : url.slice(cut)}</span></div>
        <button ref={pin} type="button" className="pin" aria-label={(phone ? shown : open) ? "Close Jamful" : "Open Jamful"} aria-expanded={phone ? shown : open} onClick={press}><Logo size={24} /></button>
      </div>
      <div className="page">
        <div className="absolute inset-0" style={{ background: ground(under.current) }} />
        <div key={view.game} className="game-in" style={{ background: ground(view.game) }}>{hasClip(view.game) ? <Clip id={view.game} paused={view.page !== "game"} /> : <b className="name">{GAMES[view.game].title}</b>}</div>
        {hasClip(after(view.game)) && !phone ? <video hidden muted preload="auto" src={`/clips/${after(view.game)}.mp4`} /> : null}
        <Reveal open={view.page === "profile"} from={TARGET.show}><Profile /></Reveal>
        <Reveal open={view.page === "games"}><div className="library absolute inset-0 overflow-y-auto bg-ground"><Library /></div></Reveal>
        <Reveal open={view.page === "avatar"} full><Studio onDone={() => demo.go({ page: "game" })} /></Reveal>
        {phone && step === "avatar" && you ? <TryOn /> : null}
      </div>
      <div className="hole" data-open={shown}><div className="popup" data-glow={!met && view.page !== "avatar"} inert={!open || tucked}>{you ? <Popup start={start} /> : null}<Ring step={step} /></div></div>
    </div>
  );
}

const useYou = () => { const p = useOwnAvatar(); return useMemo(() => (p ? unpackAvatar(p)! : outfits.Wizard!), [p]); };
export const Stage = ({ step }: { step: Step }) => <><Buddy look={useYou()} pose="sit" size={188} className="ledge" label="Avatar" onPress={() => demo.go({ page: "avatar" })} /><Demo step={step} /></>;
export const Gus = () => <Buddy look="Knight" pose="sit" size={150} className="onword" />;
export const Hanging = () => <Buddy look="Jumper" hang pose="stretch" size={230} className="seam" delay={2} />;
export const You = () => <Buddy look={useYou()} size={260} pose="wave" />;
