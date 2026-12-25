import { AvatarBoundary } from "../../components/avatar-boundary";
import { useState, useEffect, useRef, useMemo } from "react";
import { createRoot } from "react-dom/client";
import { Dices, Scan, Check } from "lucide-react";
import { type Avatar } from "@jamful/avatar";
import { shuffle } from "@jamful/avatar/collection";
import { Wardrobe, type Tab } from "./wardrobe";
import { readAvatar, saveAvatar } from "../../avatar/storage";
import { renderer, rig, type Reaction } from "@jamful/avatar/engine";

import "@fontsource-variable/nunito/index.css";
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
function App() {
  const [a, set] = useState(readAvatar);
  const [preview, tryOn] = useState<Avatar | null>(null);
  const displayed = preview ?? a;
  const [tab, select] = useState<Tab>("body");

  const [saved, status] = useState("");

  const [paused, pause] = useState(() => matchMedia("(prefers-reduced-motion: reduce)").matches);

  const view = useRef<HTMLDivElement>(null);
  const distance = useRef(0),
    turn = useRef(0);
  const angle = useRef(0.26),
    drag = useRef<number | null>(null);
  const [wide, reset] = useState(false);
  const [stage] = useState(() => renderer());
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
  useEffect(() => () => stage.dispose(), [stage]);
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
  }, [model, tab, wide, paused]);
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

    set(next);
    status("");
  }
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
  function save() {
    try {
      saveAvatar(a);
      reaction.current = "save";
      status("Saved");
    } catch {
      status("Save failed");
    }
  }

  return (
    <>
      <header>
        <strong>
          <span>✦</span> Jamful
        </strong>
        <h1>Avatar studio</h1>
        <button className="primary" aria-live="polite" data-saved={saved === "Saved"} onClick={save}>
          <Check />
          {saved || "Save avatar"}
        </button>
      </header>
      <main>
        <section>
          <div className="preview">
            <div className="stage">
              <div className="floor" style={{ opacity: !wide && focus[tab] ? 0 : 1 }} />
              <div
                ref={view}
                className="view"
                tabIndex={0}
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
                  else if (distance.current > 220 && performance.now() - turn.current < 780)
                    reaction.current = "spin";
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
              <div className="actions">
                <button
                  onClick={() => {
                    change({ ...shuffle(a, "", []), move: 0, idle: 0 });
                    switchTab("body");
                  }}
                >
                  <Dices /> Randomize
                </button>
                {tab === "eyes" && !!a.glasses && (
                  <button className="eye-preview" onClick={() => setShowFrames(!showFrames)}>
                    {peek ? "Show eyewear" : "Hide eyewear"}
                  </button>
                )}
                {focus[tab] && (
                  <button
                    aria-label={wide ? "Close up" : "Full view"}
                    title={wide ? "Close up" : "Full view"}
                    onClick={() => reset(!wide)}
                  >
                    <Scan />
                  </button>
                )}
              </div>
            </div>
          </div>
          <Wardrobe
            a={a}
            tab={tab}
            select={switchTab}
            change={change}
            tryOn={tryOn}
            slide={(v) => {
              tryOn(null);
              set(v);
              status("");
            }}
          />
        </section>
      </main>
    </>
  );
}
const mount = createRoot(document.getElementById("root")!);
mount.render(
  <AvatarBoundary
    fallback={
      <main>
        <h1>Avatar studio</h1>
        <p>Enable WebGL 2 in your browser to edit your avatar.</p>
      </main>
    }
  >
    <App />
  </AvatarBoundary>,
);
