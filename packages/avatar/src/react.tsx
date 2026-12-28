/** Avatars in a page. Everything here shares one WebGL context, and loads the 3D code on first use. */
import { Component, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { emptyHanded, packAvatar, unpackAvatar, type Avatar as AvatarData } from "./catalog";
import { retrying } from "./retry";

type Engine = typeof import("./engine");
type Surface = ReturnType<Engine["renderer"]>;
type Model = ReturnType<Engine["rig"]>;

// ---- The shared context ------------------------------------------------------

let engine: Engine | undefined;
let loading: Promise<unknown> | undefined;
let surface: Surface | undefined;
/** False once a context could not be made: people become placeholders. */
let webgl = true;
/** The 3D code did not load, even after trying again. People become placeholders too. */
let unloaded = false;
let worked = false;
/** Bumped when everything on screen has to be drawn again. */
let generation = 0;
let users = 0;
let release: ReturnType<typeof setTimeout> | undefined;
let retry: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}
const emit = () => listeners.forEach((listener) => listener());
function redrawAll() {
  cache.clear();
  cachedBytes = 0;
  generation++;
  emit();
}

/** Never rejects. A failure is not kept: whoever asks next starts over. */
function load() {
  return (loading ??= retrying(() => import("./engine")).then(
    (module) => {
      engine = module;
      if (!unloaded) return;
      unloaded = false;
      emit();
    },
    () => {
      loading = undefined;
      unloaded = true;
      emit();
    },
  ));
}

/** Changes when the context comes back, or when there turns out to be none. */
function useGraphics() {
  useSyncExternalStore(subscribe, () => `${generation}:${webgl}:${unloaded}`, () => "0:true:false");
  return { generation, webgl: webgl && !unloaded };
}

function drop() {
  if (!surface) return;
  surface.canvas.removeEventListener("webglcontextlost", lost);
  surface.dispose();
  surface = undefined;
}

/** A lost context is thrown away, and a new one made a moment later. */
function lost() {
  drop();
  clearTimeout(retry);
  retry = setTimeout(() => {
    webgl = true;
    redrawAll();
  }, 500);
}

function gpu(): Surface | null {
  if (surface || !engine) return surface ?? null;
  if (!webgl) return null;
  try {
    surface = engine.renderer(true);
    surface.canvas.addEventListener("webglcontextlost", lost);
    worked = true;
  } catch {
    webgl = false;
    // It worked before, so the graphics process is probably restarting.
    if (worked) {
      clearTimeout(retry);
      retry = setTimeout(() => {
        webgl = true;
        redrawAll();
      }, 3000);
    }
    queueMicrotask(emit);
  }
  return surface ?? null;
}

const isLost = (s: Surface) => !!(s.canvas.getContext("webgl2") as WebGL2RenderingContext | null)?.isContextLost();

/** Held while something on screen may need drawing. The context goes after a quiet half minute. */
function hold() {
  users++;
  clearTimeout(release);
  return () => {
    if (!--users) release = setTimeout(drop, 30_000);
  };
}

// ---- Framing -----------------------------------------------------------------

/** Standing faces the viewer, a little to the right. Walking turns to where it is going. */
const STAND = 0.245;
const SIDE = { angle: 0.75, zoom: 0.91, offset: -0.2 };
type Pose = "stand" | "side";
const TILT = Math.atan2(1.25, 9);
/** How much of its box a standing person fills. */
const FILL = 0.96;

type Mesh = { isMesh?: boolean; geometry: any; matrixWorld: { elements: number[] } };

/** The edges of what is drawn, as the camera sees it. Exact, so nothing is cut off and no room is wasted. */
function edges(model: Model) {
  model.world.updateMatrixWorld(true);
  const cos = Math.cos(TILT);
  const sin = Math.sin(TILT);
  const box = { left: Infinity, right: -Infinity, bottom: Infinity, top: -Infinity };
  model.world.traverseVisible((node) => {
    const mesh = node as unknown as Mesh;
    if (!mesh.isMesh) return;
    const e = mesh.matrixWorld.elements as any;
    const across = (x: number, y: number, z: number) => e[0] * x + e[4] * y + e[8] * z + e[12];
    const up = (x: number, y: number, z: number) =>
      (e[1] * x + e[5] * y + e[9] * z + e[13]) * cos - (e[2] * x + e[6] * y + e[10] * z + e[14]) * sin;
    mesh.geometry.boundingBox ?? mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox;
    // Most parts are well inside the ones before them, and need no closer look.
    let inside = true;
    for (let corner = 0; corner < 8 && inside; corner++) {
      const [x, y, z] = [corner & 1 ? max.x : min.x, corner & 2 ? max.y : min.y, corner & 4 ? max.z : min.z];
      const [h, v] = [across(x, y, z), up(x, y, z)];
      inside = h >= box.left && h <= box.right && v >= box.bottom && v <= box.top;
    }
    if (inside) return;
    const points = mesh.geometry.attributes.position;
    for (let i = 0; i < points.count; i++) {
      const [x, y, z] = [points.getX(i), points.getY(i), points.getZ(i)];
      const h = across(x, y, z);
      const v = up(x, y, z);
      if (h < box.left) box.left = h;
      if (h > box.right) box.right = h;
      if (v < box.bottom) box.bottom = v;
      if (v > box.top) box.top = v;
    }
  });
  return box;
}

/** As large as the box allows, in the middle, with the feet on its bottom edge so that a list looks even. */
function fill(model: Model) {
  const { left, right, bottom, top } = edges(model);
  const size = Math.max(right - left, top - bottom);
  if (!(size > 0)) return { zoom: 1, offset: 0 };
  model.world.position.x -= (left + right) / 2;
  return { zoom: (4 * FILL) / size, offset: (-size / 2 - bottom) / Math.cos(TILT) };
}

/** The walking frame. Zooms out for the few who are too tall or wide for the usual one. */
function fitWalk(model: Model) {
  const { zoom, offset } = SIDE;
  model.world.updateMatrixWorld(true);
  let reach = 0;
  const point = model.world.position.clone();
  model.world.traverseVisible((node) => {
    const mesh = node as { isMesh?: boolean; geometry?: any; matrixWorld: any };
    if (!mesh.isMesh) return;
    mesh.geometry.boundingBox ?? mesh.geometry.computeBoundingBox();
    const { min, max } = mesh.geometry.boundingBox;
    for (let corner = 0; corner < 8; corner++) {
      point.set(corner & 1 ? max.x : min.x, corner & 2 ? max.y : min.y, corner & 4 ? max.z : min.z);
      point.applyMatrix4(mesh.matrixWorld);
      const y = (point.y + offset) * Math.cos(TILT) - point.z * Math.sin(TILT);
      reach = Math.max(reach, Math.abs(point.x), Math.abs(y));
    }
  });
  return { zoom: reach ? Math.min(zoom, 2 / reach) : zoom, offset };
}

// ---- Still people ------------------------------------------------------------

/** Finished pictures, oldest first. */
const cache = new Map<string, HTMLCanvasElement>();
let cachedBytes = 0;
const CACHE_BYTES = 24 * 1024 * 1024;

function remember(key: string, picture: HTMLCanvasElement) {
  cache.set(key, picture);
  cachedBytes += picture.width * picture.height * 4;
  for (const [old, canvas] of cache) {
    if (cachedBytes <= CACHE_BYTES) break;
    cache.delete(old);
    cachedBytes -= canvas.width * canvas.height * 4;
  }
}

function recall(key: string) {
  const picture = cache.get(key);
  if (picture) {
    cache.delete(key);
    cache.set(key, picture);
  }
  return picture;
}

/** Drawn at twice the size and scaled down, which smooths the edges. */
const oversize = (px: number) => Math.max(px, Math.min(512, px * 2));

function picture(packed: string, px: number, pose: Pose): HTMLCanvasElement | null {
  const draw = gpu();
  if (!draw) return null;
  const model = engine!.rig(unpackAvatar(packed)!, true);
  try {
    model.update(0, pose === "side" ? SIDE.angle : STAND, true);
    const big = oversize(px);
    const { zoom, offset } = pose === "side" ? fitWalk(model) : fill(model);
    draw.draw(model.world, big, big, zoom, offset);
    if (isLost(draw)) return null;
    const out = document.createElement("canvas");
    out.width = out.height = px;
    const context = out.getContext("2d")!;
    context.imageSmoothingQuality = "high";
    context.drawImage(draw.canvas, 0, draw.canvas.height - big, big, big, 0, 0, px, px);
    return out;
  } finally {
    model.dispose();
  }
}

/** A few drawings per frame, so scrolling a long list stays smooth. */
const queue = new Set<() => void>();
let pumping = 0;
function pump() {
  const start = performance.now();
  let done = 0;
  for (const job of queue) {
    queue.delete(job);
    job();
    if (++done >= 4 || performance.now() - start > 8) break;
  }
  pumping = queue.size ? requestAnimationFrame(pump) : 0;
}
function schedule(job: () => void) {
  queue.add(job);
  pumping ||= requestAnimationFrame(pump);
}

// ---- Near the viewport -------------------------------------------------------

type Watcher = { observer: IntersectionObserver; changed: Map<Element, (near: boolean) => void> };
const watchers = new Map<Element | null, Watcher>();

function scroller(element: Element) {
  for (let node = element.parentElement; node && node !== document.body; node = node.parentElement) {
    const { overflowX, overflowY } = getComputedStyle(node);
    if (/auto|scroll/.test(overflowX + overflowY)) return node;
  }
  return null;
}

/** Calls back when the element comes within a screenful or so of being seen, and when it leaves. */
function watch(element: Element, changed: (near: boolean) => void) {
  const root = scroller(element);
  let watcher = watchers.get(root);
  if (!watcher) {
    const map: Watcher["changed"] = new Map();
    const observer = new IntersectionObserver(
      (entries) => entries.forEach((entry) => map.get(entry.target)?.(entry.isIntersecting)),
      { root, rootMargin: "300px" },
    );
    watchers.set(root, (watcher = { observer, changed: map }));
  }
  const { observer, changed: map } = watcher;
  map.set(element, changed);
  observer.observe(element);
  return () => {
    observer.unobserve(element);
    map.delete(element);
    if (!map.size) {
      observer.disconnect();
      watchers.delete(root);
    }
  };
}

const pixels = (size: number) => Math.round(size * Math.min(3, window.devicePixelRatio || 1));

/** What is shown where there is no WebGL, or where drawing is not possible for some other reason. */
function Placeholder({ size, className }: { size: number; className?: string }) {
  // The big boxes around walkers get a smaller circle, so the row does not crowd.
  const circle = size > 72 ? Math.round(size * 0.6) : size;
  return (
    <span
      className={className}
      aria-hidden
      style={{ display: "inline-flex", flex: "none", width: size, height: size, alignItems: "center", justifyContent: "center" }}
    >
      <svg width={circle * 0.8} height={circle * 0.8} viewBox="0 0 24 24" fill="none" stroke="#a1a1aa" strokeWidth="1.6" strokeLinecap="round">
        <circle cx="12" cy="12" r="12" fill="#27272a" stroke="none" />
        <circle cx="12" cy="9.5" r="3.2" />
        <path d="M6.5 18c.9-2.6 3-3.9 5.5-3.9s4.600 1.300 5.500 3.9" />
      </svg>
    </span>
  );
}

/** A person who can't be drawn stands as a placeholder, and the page around them carries on. */
class Safe extends Component<{ fallback: ReactNode; children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  render() {
    return this.state.broken ? this.props.fallback : this.props.children;
  }
}

/**
 * One still person, `size` CSS pixels square. Without `gear` their hands are empty.
 * Drawn only when near the viewport. `pose="side"` turns them to the right.
 */
export function Avatar(props: ComponentProps<typeof Still>) {
  return (
    <Safe fallback={<Placeholder size={props.size ?? 42} className={props.className} />}>
      <Still {...props} />
    </Safe>
  );
}

function Still({
  avatar,
  size = 42,
  gear = false,
  pose = "stand",
  className,
}: {
  avatar: AvatarData;
  size?: number;
  gear?: boolean;
  pose?: Pose;
  className?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const graphics = useGraphics();
  const packed = useMemo(() => packAvatar(gear ? avatar : emptyHanded(avatar)), [avatar, gear]);
  /** Who failed to draw, so that a change of clothes is tried again. */
  const [broken, setBroken] = useState<string | null>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const px = pixels(size);
    const key = `${px}${pose}${packed}`;
    let near = false;
    let painted = false;
    let free: (() => void) | undefined;

    const paint = () => {
      if (!near || painted || !engine) return;
      try {
        let image = recall(key);
        if (!image) {
          const made = picture(packed, px, pose);
          if (!made) return;
          remember(key, (image = made));
        }
        canvas.width = canvas.height = px;
        canvas.getContext("2d")!.drawImage(image, 0, 0);
        painted = true;
      } catch (error) {
        console.error(error);
        setBroken(packed);
      }
    };
    const want = () => {
      if (cache.has(key)) paint();
      else schedule(paint);
    };
    const unwatch = watch(canvas, (now) => {
      if (now === near) return;
      near = now;
      if (near) {
        free = hold();
        void load().then(() => near && want());
      } else {
        queue.delete(paint);
        free?.();
        // Gives the pixels back. The picture stays in the cache.
        canvas.width = canvas.height = 0;
        painted = false;
      }
    });
    return () => {
      unwatch();
      queue.delete(paint);
      if (near) free?.();
      near = false;
    };
  }, [packed, size, pose, broken === packed, graphics.generation, graphics.webgl]);

  if (!graphics.webgl || broken === packed) return <Placeholder size={size} className={className} />;
  return (
    <canvas
      ref={ref}
      width={0}
      height={0}
      aria-hidden
      className={className}
      style={{ display: "block", flex: "none", width: size, height: size }}
    />
  );
}

// ---- The walking row ---------------------------------------------------------

export type SquadMember = {
  /** Stable key. The name is used without one. */
  id?: string;
  name: string;
  avatar: AvatarData;
  walking?: boolean;
  faded?: boolean;
  /** Asked and not yet here: standing in a dashed circle. */
  invited?: boolean;
  ready?: boolean;
  /** Makes them a button, with a pencil on hover. For your own avatar. */
  onPress?: () => void;
  /** Accessible name of that button. */
  pressLabel?: string;
};

const ART = 88;
const MUTED = "var(--color-muted, #a1a1aa)";
const AMBER = "var(--color-amber, #f5a524)";
const AMBER_INK = "var(--color-amber-ink, #1a1205)";
const INK = "var(--color-ink, #f4f4f5)";
const GROUND = "var(--color-ground, #0c0c0e)";

const ROW_CSS = `
.jam-row button{border:0;margin:0;padding:0;background:none;color:inherit;font:inherit;cursor:pointer;border-radius:12px}
.jam-row .jam-pencil{opacity:0;transition:opacity .12s}
.jam-row button:hover .jam-pencil,.jam-row button:focus-visible .jam-pencil{opacity:1}
.jam-ground{animation:jam-ground .62s linear infinite}
@keyframes jam-ground{to{background-position-x:-24px}}
@media (prefers-reduced-motion:reduce){.jam-ground{animation:none}}
`;

/** For screen readers. */
const UNSEEN = { position: "absolute", width: 1, height: 1, overflow: "hidden", clipPath: "inset(50%)", whiteSpace: "nowrap" } as const;

const walks = (member: SquadMember) => !!member.walking && !member.faded && !member.invited;

/** Animates every walker in one render pass, then hands each their own square. */
function useWalk(people: SquadMember[], canvases: Map<string, HTMLCanvasElement>, row: React.RefObject<HTMLElement | null>) {
  const graphics = useGraphics();
  const walkers = people.filter(walks).map((member) => ({
    key: member.id ?? member.name,
    packed: packAvatar({ ...member.avatar }),
  }));
  const signature = JSON.stringify(walkers);
  const [broken, setBroken] = useState<string | null>(null);
  /** The walk is given up, and each stands still instead, or as a placeholder. */
  const failed = (error: unknown) => {
    console.error(error);
    setBroken(signature);
  };

  useEffect(() => {
    const list = JSON.parse(signature) as typeof walkers;
    if (!list.length || !row.current || broken === signature) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const px = pixels(ART);
    const big = oversize(px);
    let models: Model[] = [];
    let group: ReturnType<Engine["partyGroup"]> | undefined;
    let zoom = SIDE.zoom;
    let frame = 0;
    let last = 0;
    let seen = false;
    let gone = false;
    const free = hold();

    function draw(ms: number) {
      const gl = gpu();
      if (!gl || !group) return;
      const still = reduced.matches;
      const seconds = last ? (ms - last) / 1000 : 0;
      last = ms;
      for (const model of models) model.update(seconds, SIDE.angle, still);
      gl.draw(group, big * models.length, big, zoom, SIDE.offset);
      list.forEach(({ key }, i) => {
        const canvas = canvases.get(key);
        if (!canvas) return;
        if (canvas.width !== px) canvas.width = canvas.height = px;
        const context = canvas.getContext("2d")!;
        context.imageSmoothingQuality = "high";
        context.clearRect(0, 0, px, px);
        context.drawImage(gl.canvas, i * big, gl.canvas.height - big, big, big, 0, 0, px, px);
      });
    }
    function tick(ms: number) {
      try {
        // Thirty a second is plenty for a walk.
        if (ms - last >= 1000 / 30 - 2) draw(ms);
      } catch (error) {
        return failed(error);
      }
      frame = requestAnimationFrame(tick);
    }
    function sync() {
      cancelAnimationFrame(frame);
      last = 0;
      if (!seen || gone || !group) return;
      draw(performance.now());
      if (!reduced.matches) frame = requestAnimationFrame(tick);
    }

    void load().then(() => {
      if (gone || !gpu()) return;
      models = list.map(({ packed }, i) => {
        // Move 1 is the plain walk. Each starts at a different step.
        const model = engine!.rig({ ...unpackAvatar(packed)!, move: 1, idle: 0 }, true);
        model.resume(i * 0.31);
        model.update(0, SIDE.angle, true);
        return model;
      });
      zoom = Math.min(...models.map((model) => fitWalk(model).zoom));
      group = engine!.partyGroup(
        models.map((model) => model.world),
        zoom,
      );
      sync();
    }).catch(failed);
    // rAF already stops in a hidden tab; this also stops it when the row is scrolled away.
    const unwatch = watch(row.current, (near) => {
      seen = near;
      sync();
    });
    reduced.addEventListener("change", sync);
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      unwatch();
      reduced.removeEventListener("change", sync);
      models.forEach((model) => model.dispose());
      free();
    };
  }, [signature, broken === signature, graphics.generation, graphics.webgl]);

  return graphics.webgl && broken !== signature;
}

/**
 * The squad line: people walking right over moving ground, names above. Only those with
 * `walking` move. `onInvite` adds the + circle. `children` go over the row.
 */
export function SquadRow({
  people,
  onInvite,
  inviteLabel = "Invite friend to squad",
  hint = (button) => button,
  className,
  children,
}: {
  people: SquadMember[];
  onInvite?: () => void;
  inviteLabel?: string;
  /** Puts a tooltip around the + button. */
  hint?: (button: ReactElement) => ReactNode;
  className?: string;
  children?: ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);
  const [canvases] = useState(() => new Map<string, HTMLCanvasElement>());
  const webglWorks = useWalk(people, canvases, row);
  const column = { width: 56, flex: "none", display: "flex", flexDirection: "column", alignItems: "center" } as const;

  return (
    <div
      ref={row}
      className={className ? `jam-row ${className}` : "jam-row"}
      style={{
        position: "relative",
        flex: "none",
        height: 90,
        boxSizing: "border-box",
        padding: "0 16px 3px",
        display: "flex",
        alignItems: "flex-end",
        justifyContent: "center",
        gap: 16,
      }}
    >
      <style>{ROW_CSS}</style>
      {onInvite ? (
        <div style={{ ...column, paddingBottom: 12 }}>
          {hint(
            <button
              type="button"
              aria-label={inviteLabel}
              onClick={onInvite}
              style={{
                width: 44,
                height: 44,
                boxSizing: "border-box",
                border: "2px dashed #63636b",
                borderRadius: 99,
                color: MUTED,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round">
                <path d="M12 5v14M5 12h14" />
              </svg>
            </button>,
          )}
        </div>
      ) : null}
      {people.map((member) => {
        const key = member.id ?? member.name;
        const quiet = member.faded || member.invited;
        const label = (
          <span
            title={member.name}
            style={{
              maxWidth: 68,
              overflow: "hidden",
              textOverflow: "ellipsis",
              whiteSpace: "nowrap",
              fontSize: 12,
              lineHeight: "16px",
              color: member.onPress ? INK : MUTED,
            }}
          >
            {member.name}
            {quiet ? <span style={UNSEEN}>{member.invited ? ", invited" : ", away"}</span> : null}
          </span>
        );
        if (member.invited) {
          return (
            <div key={key} style={{ ...column, gap: 8, paddingBottom: 6, opacity: 0.6 }}>
              {label}
              <span
                style={{
                  display: "flex",
                  width: 56,
                  height: 56,
                  boxSizing: "border-box",
                  border: "2px dashed #8a8a93",
                  borderRadius: 99,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Avatar avatar={member.avatar} size={48} gear />
              </span>
            </div>
          );
        }
        const body = (
          <>
            {label}
            <span style={{ position: "relative", display: "block", margin: "-8px -16px -9px", width: ART, height: ART }}>
              {walks(member) && webglWorks ? (
                <canvas
                  ref={(node) => {
                    if (node) canvases.set(key, node);
                    return () => void canvases.delete(key);
                  }}
                  aria-hidden
                  style={{ display: "block", width: ART, height: ART }}
                />
              ) : (
                <Avatar avatar={member.avatar} size={ART} gear pose="side" />
              )}
            </span>
            {member.ready ? (
              <span
                role="img"
                aria-label="Ready"
                style={{
                  position: "absolute",
                  right: -8,
                  top: 12,
                  width: 20,
                  height: 20,
                  boxSizing: "border-box",
                  borderRadius: 99,
                  border: `2px solid ${GROUND}`,
                  background: AMBER,
                  color: AMBER_INK,
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <svg aria-hidden width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M5 12.5l4.5 4.5L19 7.500" />
                </svg>
              </span>
            ) : null}
          </>
        );
        const style = { ...column, position: "relative", opacity: quiet ? 0.45 : 1 } as const;
        return member.onPress ? (
          <button key={key} type="button" aria-label={member.pressLabel ?? member.name} onClick={member.onPress} style={style}>
            {body}
            <span
              className="jam-pencil"
              style={{
                position: "absolute",
                right: -10,
                bottom: 2,
                width: 24,
                height: 24,
                borderRadius: 99,
                background: INK,
                color: GROUND,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <svg aria-hidden width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                <path d="M4 20h4L19.500 8.500a2.100 2.100 0 0 0-3-3L5 17v3Z" />
                <path d="m14.500 7.500 3 3" />
              </svg>
            </span>
          </button>
        ) : (
          <div key={key} style={style}>
            {body}
          </div>
        );
      })}
      <div
        aria-hidden
        className={people.some(walks) ? "jam-ground" : undefined}
        style={{
          position: "absolute",
          left: 0,
          right: 0,
          bottom: 0,
          height: 3,
          background: "repeating-linear-gradient(90deg,#71717a 0 16px,transparent 16px 24px)",
          backgroundSize: "24px 3px",
        }}
      />
      {children}
    </div>
  );
}

// ---- The studio's miniatures -------------------------------------------------

const moving3d = new Set<(ms: number) => void>();
let miniFrame = 0;
function miniTick(ms: number) {
  for (const draw of moving3d) {
    try {
      draw(ms);
    } catch (error) {
      moving3d.delete(draw);
      console.error(error);
    }
  }
  if (moving3d.size) miniFrame = requestAnimationFrame(miniTick);
}

/** A 160px canvas for the studio: single items (`detail`) and small groups, moving or not. */
export function MiniAvatar(props: ComponentProps<typeof Mini>) {
  return (
    <Safe fallback={<Placeholder size={160} className={props.className} />}>
      <Mini {...props} />
    </Safe>
  );
}

function Mini({
  avatar,
  moving = false,
  className,
  detail,
  isolate = false,
  companions,
}: {
  avatar: AvatarData;
  moving?: boolean;
  className?: string;
  detail?: string;
  isolate?: boolean;
  companions?: AvatarData[];
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const graphics = useGraphics();
  const [broken, setBroken] = useState<Error>();
  // Thrown while rendering, which the boundary around this catches.
  if (broken) throw broken;
  useEffect(() => {
    if (!ref.current) return;
    const canvas = ref.current,
      ctx = canvas.getContext("2d")!;
    const free = hold();
    let models: Model[] = [];
    let gone = false;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let last = -Infinity;
    const idle = avatar.move === 5 && !companions;
    const width = 160 * (1 + (companions?.length ?? 0));
    let group: ReturnType<Engine["partyGroup"]> | undefined;

    function draw(ms: number) {
      const still = !moving || reduced.matches || idle;
      if ((still && last !== -Infinity) || ms - last < 1000 / 30 - 1) return;
      const gl = gpu();
      if (!gl || !group) return;
      for (const model of models)
        model.update(
          Number.isFinite(last) ? (ms - last) / 1000 : 0,
          detail === "back" || detail === "tail"
            ? 2.74
            : detail === "eyes" || detail === "mustache" || detail === "beard"
              ? 0
              : 0.245,
          still,
        );
      last = ms;
      const [zoom, offset] =
        detail === "beard"
          ? [2.45, 0.276]
          : detail === "mustache"
            ? [2.97, 0.17]
            : detail === "glasses" || detail === "brows" || detail === "face"
              ? [2.48, -0.177]
              : detail === "hair" || detail === "pin"
                ? [1.436, -0.404]
                : detail === "shirt" || detail === "waist"
                  ? [1.798, 0.392]
                  : detail === "back" || detail === "tail"
                    ? [0.986, -0.148]
                    : detail === "gloves" || detail === "wrists"
                      ? [1.28, 0.016]
                      : detail === "eyes"
                        ? [3.18, -0.19]
                        : detail === "head"
                          ? [1.5, -0.798]
                          : detail === "feet"
                            ? [2.34, 1.04]
                            : detail === "wear"
                              ? [1.46, 0.13]
                              : [avatar.hand === 1 ? 0.819 : moving ? 0.918 : 0.988, -0.2];
      const framed =
        detail && (isolate || detail === "hand" || detail === "offhand")
          ? engine!.framePart(models[0]!.world, detail)
          : null;
      gl.draw(group, width, 160, framed?.zoom ?? (companions ? 0.91 : zoom), framed?.offset ?? offset);
      ctx.clearRect(0, 0, width, 160);
      ctx.drawImage(gl.canvas, 0, gl.canvas.height - 160, width, 160, 0, 0, width, 160);
    }
    function sync() {
      if (moving && !reduced.matches && !idle) {
        if (!moving3d.size) miniFrame = requestAnimationFrame(miniTick);
        moving3d.add(draw);
      } else {
        moving3d.delete(draw);
        if (!moving3d.size) cancelAnimationFrame(miniFrame);
        last = -Infinity;
        draw(performance.now());
      }
    }
    void load()
      .then(() => {
        if (gone || !gpu()) return;
        models = [avatar, ...(companions ?? [])].map((member) => engine!.rig(member, true));
        group = engine!.partyGroup(
          models.map((model) => model.world),
          0.91,
        );
        sync();
        reduced.addEventListener("change", sync);
      })
      .catch(setBroken);
    return () => {
      gone = true;
      reduced.removeEventListener("change", sync);
      moving3d.delete(draw);
      models.forEach((model) => model.dispose());
      if (!moving3d.size) cancelAnimationFrame(miniFrame);
      free();
    };
  }, [avatar, moving, detail, companions, isolate, graphics.generation, graphics.webgl]);
  if (!graphics.webgl) return <Placeholder size={160} className={className} />;
  return (
    <canvas ref={ref} width={160 * (1 + (companions?.length ?? 0))} height={160} className={className} aria-hidden />
  );
}
