/** The avatar studio. Changes save by themselves. */
import { useState, useEffect, useRef, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { Scan, Undo2 } from "lucide-react";
import { starter, unpackAvatar, type Avatar } from "@jamful/avatar";
import { shuffle } from "@jamful/avatar/collection";
import { renderer, rig, type Reaction } from "@jamful/avatar/engine";
import { Brand } from "../../components/games/brand";
import { cn, Dice } from "../../components/ui";
import { avatarStore } from "../../lib/stores";
import { still, useSavedAvatar } from "./saving";
import { Wardrobe, type Tab } from "./wardrobe";
import noWebgl from "./no-webgl.webp";
import "./style.css";

const focus: Partial<Record<Tab, number[]>> = {
  eyes: [1.92, -0.23],
  brows: [1.88, -0.31],
  hair: [1.36, -0.48],
  beard: [1.79, 0.052],
  mustache: [1.9, 0],
  glasses: [1.78, -0.21],
  face: [1.77, -0.132],
  pin: [1.38, -0.76],
  shirt: [1.45, 0.22],
  wrists: [1.18, 0.11],
  head: [1.38, -0.76],
  feet: [1.82, 0.87],
  wear: [1.42, 0.15],
};
/** A button on the picture. */
const ON_STAGE =
  "pointer-events-auto flex h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-ground text-sm font-semibold whitespace-nowrap";

type Stage = ReturnType<typeof renderer>;

function makeStage(): Stage | null {
  try {
    return renderer();
  } catch {
    return null;
  }
}

/** Pauses, in ms, before each new try at a drawing surface once the browser has taken it away. */
const RETRY_MS = [300, 1500, 5000];

/** The drawing surface. A lost one is thrown away for a new one, as the browser may never give it back. */
function useStage(first: Stage): Stage | null {
  const [stage, setStage] = useState<Stage | null>(first);
  useEffect(() => {
    if (!stage) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const lost = () => {
      stage.canvas.remove();
      const again = (tries: number) => {
        timer = setTimeout(() => {
          const next = makeStage();
          if (next || tries + 1 === RETRY_MS.length) setStage(next);
          else again(tries + 1);
        }, RETRY_MS[tries]);
      };
      again(0);
    };
    stage.canvas.addEventListener("webglcontextlost", lost);
    return () => {
      clearTimeout(timer);
      stage.canvas.removeEventListener("webglcontextlost", lost);
      stage.canvas.remove();
      stage.dispose();
    };
  }, [stage]);
  return stage;
}

function App({ first, initial }: { first: Stage; initial: Avatar }) {
  const stage = useStage(first);
  return stage ? <Studio stage={stage} initial={initial} /> : <NoStudio />;
}

function Studio({ stage, initial }: { stage: Stage; initial: Avatar }) {
  const { avatar: a, change: keepChange, slide, endSlide, undo, canUndo, failed, retry } = useSavedAvatar(initial);
  const [preview, tryOn] = useState<Avatar | null>(null);
  const displayed = preview ?? a;
  const [tab, select] = useState<Tab>("body");

  const [paused, pause] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);

  const view = useRef<HTMLDivElement>(null);
  const distance = useRef(0),
    turn = useRef(0);
  const angle = useRef(0.26),
    drag = useRef<number | null>(null);
  const [wide, reset] = useState(false);
  const pointer = useRef<{ x: number; y: number } | undefined>(undefined);
  const reaction = useRef<Reaction | undefined>(undefined);

  useEffect(() => {
    const media = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => pause(media.matches);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);

  const [showFrames, setShowFrames] = useState(false);
  const peek = tab === "eyes" && !!a.glasses && !showFrames;
  const model = useMemo(() => rig(peek ? { ...displayed, glasses: 0 } : displayed), [displayed, peek]);
  const pose = useRef<ReturnType<typeof model.pose> | null>(null);
  useEffect(() => {
    if (pose.current) model.resume(pose.current);
    return () => {
      pose.current = model.pose();
      model.dispose();
    };
  }, [model]);
  const camera = useRef([0.87, -0.1]);
  useEffect(() => {
    const el = view.current!;
    if (stage.canvas.parentNode !== el) el.append(stage.canvas);
    let id = 0,
      last = performance.now(),
      lastAngle = NaN,
      lastSize = "";
    const full = (!wide && !(tab === "wear" && a.wear === 2) && focus[tab]) || null;
    // Reserve headroom for tall builds without counteracting the proportion sliders.
    const scale = full?.[0] ?? 0.79;
    const offset = full?.[1] ?? -0.29;
    const tall = Math.max(0, (a.height - 50) / 50);
    const longLegs = Math.max(0, (a.legLength - 50) / 50);
    const margin = full ? tall * 0.11 + longLegs * 0.06 : 0;

    function frame(ms: number) {
      const size = el.clientWidth + "x" + el.clientHeight;
      if (
        (paused || a.move === 5) &&
        angle.current === lastAngle &&
        size === lastSize &&
        Math.abs(camera.current[0] - scale) < 0.001 &&
        Math.abs(camera.current[1] - offset) < 0.001
      ) {
        id = requestAnimationFrame(frame);
        return;
      }
      lastSize = size;
      lastAngle = angle.current;
      const dt = (ms - last) / 1000;
      last = ms;
      if (reaction.current) {
        model.react(reaction.current);
        reaction.current = undefined;
      }
      const step = paused ? 1 : 1 - Math.exp(-11 * dt);
      const c = camera.current;
      c[0] += (scale - c[0]) * step;
      c[1] += (offset - c[1]) * step;

      model.update(dt, angle.current, paused, pointer.current);
      const w = el.clientWidth,
        h = el.clientHeight,
        d = Math.min(2, Math.max(1.25, devicePixelRatio));
      const aspect = w / h;
      const fit = Math.min(1, aspect / (full ? 0.94 : a.back ? 1.17 : 1.055));
      el.parentElement!.style.setProperty("--ground", 50 - 43.4 * scale * fit + "%");
      stage.draw(
        model.world,
        Math.round(w * d),
        Math.round(h * d),
        (c[0] - margin) * fit,
        c[1] - (full?.[0] === 1.38 ? tall * 0.12 : 0),
      );
      id = requestAnimationFrame(frame);
    }
    id = requestAnimationFrame(frame);
    return () => cancelAnimationFrame(id);
  }, [stage, model, tab, wide, paused]);
  function change(next: Avatar) {
    tryOn(null);
    if (tab === "wear" && next.wear !== a.wear) angle.current = next.wear === 2 ? 2.76 : 0.26;
    reaction.current =
      next.head !== a.head
        ? "head"
        : next.hand !== a.hand
          ? "hand"
          : next.feet !== a.feet
            ? "feet"
            : "change";

    keepChange(next);
  }
  function stepBack() {
    tryOn(null);
    if (undo()) reaction.current = "change";
  }
  const back = useRef(stepBack);
  back.current = stepBack;
  useEffect(() => {
    function keys(e: KeyboardEvent) {
      if (e.key.toLowerCase() !== "z" || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      e.preventDefault();
      back.current();
    }
    window.addEventListener("keydown", keys);
    return () => window.removeEventListener("keydown", keys);
  }, []);
  function switchTab(id: Tab) {
    tryOn(null);
    select(id);
    setShowFrames(false);

    angle.current = ["eyes", "face", "mustache", "beard", "brows", "glasses"].includes(id)
      ? 0
      : id === "back" || id === "tail" || (id === "wear" && a.wear === 2)
        ? 2.76
        : 0.26;
    reset(false);
  }
  return (
    <main className="mx-auto flex max-w-[1384px] flex-col gap-5 px-4 pt-5 pb-7 min-[760px]:h-dvh min-[760px]:max-h-[960px] min-[760px]:min-h-[600px] min-[760px]:px-8">
      <div className="flex h-11 shrink-0 items-center">
        <Brand />
        <h1 className="sr-only">Avatar studio</h1>
      </div>
      <div className="flex min-h-0 flex-1 flex-col gap-5 min-[760px]:grid min-[760px]:grid-cols-[minmax(0,520fr)_minmax(0,584fr)] min-[760px]:grid-rows-[minmax(0,1fr)] min-[760px]:gap-8">
        <div className="relative shrink-0 overflow-hidden rounded-card bg-[radial-gradient(circle_at_50%_52%,#55555f_0%,#33333a_45%,#1f1f23_85%)] max-[759px]:h-[42dvh] max-[759px]:min-h-64">
          <div
            aria-hidden
            className="absolute left-[18%] h-[11%] w-[64%] rounded-[50%] bg-white/8 transition-opacity duration-200"
            style={{ bottom: "calc(var(--ground, 16%) - 5.5%)", opacity: !wide && focus[tab] ? 0 : 1 }}
          />
          <div
            ref={view}
            className="absolute inset-0 cursor-grab touch-none rounded-card -outline-offset-4 active:cursor-grabbing [&_canvas]:absolute [&_canvas]:inset-0 [&_canvas]:size-full"
            tabIndex={0}
            role="application"
            aria-label="Drag or use arrow keys to rotate. Press Home to reset."
            onKeyDown={(e) => {
              if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
                e.preventDefault();
                angle.current += e.key === "ArrowLeft" ? -Math.PI / 8 : Math.PI / 8;
              } else if (e.key === "Home") {
                e.preventDefault();
                angle.current = 0.26;
                reset(true);
              }
            }}
            onPointerDown={(e) => {
              distance.current = 0;
              turn.current = performance.now();
              drag.current = e.clientX;
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerUp={() => {
              if (distance.current < 5) reaction.current = "greet";
              else if (distance.current > 220 && performance.now() - turn.current < 780) reaction.current = "spin";
            }}
            onLostPointerCapture={() => (drag.current = null)}
            onPointerLeave={() => (pointer.current = undefined)}
            onPointerMove={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              pointer.current = {
                x: ((e.clientX - rect.left) * 2) / rect.width - 1,
                y: 1 - ((e.clientY - rect.top) * 2) / rect.height,
              };
              if (drag.current !== null) {
                distance.current += Math.abs(e.clientX - drag.current);
                angle.current += (e.clientX - drag.current) * 0.015;
                drag.current = e.clientX;
              }
            }}
          />
          <div className="pointer-events-none absolute inset-x-4 top-4 flex flex-wrap gap-2">
            <button
              type="button"
              className={cn(ON_STAGE, "pr-[18px] pl-3.5")}
              onClick={() => {
                change(still(shuffle(a, "", [])));
                switchTab("body");
              }}
            >
              <Dice size={18} /> Randomize
            </button>
            <button
              type="button"
              // Not `disabled`, so focus stays when the last step is undone.
              aria-disabled={!canUndo}
              className={cn(ON_STAGE, "pr-[18px] pl-3.5 aria-disabled:cursor-default aria-disabled:text-away")}
              onClick={stepBack}
            >
              <Undo2 size={18} /> Undo
            </button>
            {tab === "eyes" && !!a.glasses && (
              <button type="button" className={cn(ON_STAGE, "px-4")} onClick={() => setShowFrames(!showFrames)}>
                {peek ? "Show eyewear" : "Hide eyewear"}
              </button>
            )}
            {focus[tab] && (
              <button
                type="button"
                className={cn(ON_STAGE, "ml-auto w-11")}
                aria-label={wide ? "Close up" : "Full view"}
                title={wide ? "Close up" : "Full view"}
                onClick={() => reset(!wide)}
              >
                <Scan size={18} />
              </button>
            )}
          </div>
          {failed ? (
            <div
              role="alert"
              className="toast absolute bottom-4 left-1/2 flex h-11 w-[250px] -translate-x-1/2 items-center rounded-full border border-line bg-raised pr-2 pl-4 text-sm font-semibold"
            >
              <span className="flex-1">Couldn't save.</span>
              <button type="button" className="h-10 rounded-full px-2 text-amber" onClick={retry}>
                Try again
              </button>
            </div>
          ) : null}
        </div>
        <div className="flex min-h-0 min-w-0 flex-col max-[759px]:h-[max(640px,72dvh)] [&>*]:flex-1">
          <Wardrobe
            a={a}
            tab={tab}
            select={switchTab}
            change={change}
            tryOn={tryOn}
            slide={(v) => {
              tryOn(null);
              slide(v);
            }}
            endSlide={endSlide}
          />
        </div>
      </div>
    </main>
  );
}

function NoStudio() {
  return (
    <main className="flex min-h-dvh flex-col px-4 pt-5 pb-7 sm:px-8">
      <div className="flex h-11 items-center">
        <Brand />
      </div>
      <div className="flex flex-1 flex-col items-center justify-center pb-20 text-center">
        <img src={noWebgl} alt="" width={120} height={120} />
        <h1 className="mt-5 font-display text-[22px] leading-7 font-bold">The studio can’t open here</h1>
        <p className="mt-1.5 text-[15px] leading-[22px] text-ink-soft">Turn on WebGL 2 in your browser</p>
      </div>
    </main>
  );
}

const root = createRoot(document.getElementById("root")!);
const first = makeStage();
if (!first) root.render(<NoStudio />);
else {
  void avatarStore.load().then((packed) => {
    root.render(<App first={first} initial={still(unpackAvatar(packed) ?? starter())} />);
  });
}
