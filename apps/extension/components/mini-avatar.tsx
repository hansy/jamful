import { useEffect, useRef } from "react";
import type { Avatar } from "@jamful/avatar";
import { renderer, rig, partyGroup, framePart } from "@jamful/avatar/engine";

// Render miniatures sequentially through one shared WebGL context. Each target
// receives just the current frame. No encoded images or animation caches.
let shared: ReturnType<typeof renderer> | undefined;
const active = new Set<(ms: number) => void>();
let frame = 0,
  release = 0,
  mounted = 0;
function tick(ms: number) {
  for (const draw of active) draw(ms);
  if (active.size) frame = requestAnimationFrame(tick);
}
export function MiniAvatar({
  avatar,
  moving = false,
  className,
  detail,
  isolate = false,
  companions,
}: {
  avatar: Avatar;
  moving?: boolean;
  className?: string;
  detail?: string;
  isolate?: boolean;
  companions?: Avatar[];
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current!,
      ctx = canvas.getContext("2d")!;
    const engine = (shared ??= renderer(true));
    mounted++;
    clearTimeout(release);
    const models = [avatar, ...(companions ?? [])].map((member) => rig(member, true));
    const width = 160 * models.length;
    const group = partyGroup(
      models.map((model) => model.world),
      0.91,
    );

    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    let last = -Infinity;
    const idle = avatar.move === 5 && !companions;
    function draw(ms: number) {
      const still = !moving || reduced.matches || idle;
      if ((still && last !== -Infinity) || ms - last < 1000 / 30 - 1) return;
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
      const fit =
        detail && (isolate || detail === "hand" || detail === "offhand") ? framePart(models[0].world, detail) : null;
      engine.draw(group, width, 160, fit?.zoom ?? (companions ? 0.91 : zoom), fit?.offset ?? offset);
      ctx.clearRect(0, 0, width, 160);
      ctx.drawImage(engine.canvas, 0, 0, width, 160, 0, 0, width, 160);
    }
    function sync() {
      if (moving && !reduced.matches && !idle) {
        if (!active.size) frame = requestAnimationFrame(tick);
        active.add(draw);
      } else {
        active.delete(draw);
        if (!active.size) cancelAnimationFrame(frame);
        last = -Infinity;
        draw(performance.now());
      }
    }
    sync();
    reduced.addEventListener("change", sync);
    return () => {
      reduced.removeEventListener("change", sync);
      active.delete(draw);
      models.forEach((model) => model.dispose());
      if (!active.size) cancelAnimationFrame(frame);
      if (!--mounted) {
        release = window.setTimeout(() => {
          shared?.dispose();
          shared = undefined;
        }, 500);
      }
    };
  }, [avatar, moving, detail, companions, isolate]);
  return (
    <canvas ref={ref} width={160 * (1 + (companions?.length ?? 0))} height={160} className={className} aria-hidden />
  );
}
