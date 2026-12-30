import { useEffect, useMemo, useRef, type CSSProperties } from "react";
import { outfits, packAvatar, unpackAvatar, type Avatar } from "@jamful/avatar";
import { Actor, FEET } from "./actor";
export const IDLE = { stand: 0, sit: 13, wave: 14, stretch: 15, dance: 10, doze: 8, meditate: 9 };
export type Look = string | Avatar;
const calm = matchMedia("(prefers-reduced-motion: reduce)");
export const mouse = { x: 0, y: 0, on: false };
addEventListener("pointermove", (e) => { mouse.x = e.clientX; mouse.y = e.clientY; mouse.on = e.pointerType !== "touch"; });
type Tick = (dt: number) => void;
const ticks = new Set<Tick>(); let last = 0;
const loop = (ms: number) => { requestAnimationFrame(loop); if (ms - last < 31 || document.hidden) return; const dt = Math.min(0.1, (ms - last) / 1000); last = ms; ticks.forEach((t) => t(dt)); };
requestAnimationFrame(loop);
// More than one change can come at once: only the last still holds.
export const near = (el: Element, tick: Tick) => { const io = new IntersectionObserver((all) => { if (all.at(-1)!.isIntersecting) ticks.add(tick); else ticks.delete(tick); }, { rootMargin: "60px" }); io.observe(el); return () => { io.disconnect(); ticks.delete(tick); }; };

/** A living avatar. Its feet (or seat) are on `bottom: 0` of its box; `hang` turns it over, feet on `top: 0`. */
export function Buddy({ look, size = 130, pose = "stand", move = 0, angle, hang, extra, className, style, onPress, label, delay = 0 }: {
  look: Look; size?: number; pose?: keyof typeof IDLE; move?: number; angle?: number; hang?: boolean; extra?: Partial<Avatar>; className?: string; style?: CSSProperties; onPress?: () => void; label?: string; delay?: number;
}) {
  const packed = useMemo(() => packAvatar({ ...(typeof look === "string" ? (outfits[look] ?? unpackAvatar(look)!) : look), ...extra }), [look, JSON.stringify(extra)]);
  const ref = useRef<HTMLCanvasElement>(null), actor = useRef<Actor | null>(null);
  useEffect(() => {
    const c = ref.current!, a = new Actor(unpackAvatar(packed)!, { move, idle: IDLE[pose], angle, seed: delay || undefined }); actor.current = a;
    const px = Math.round(size * Math.min(2, devicePixelRatio)); let drawn = false;
    const paint: Tick = (dt) => {
      if (calm.matches && drawn) return;
      const r = c.getBoundingClientRect(), f = hang ? -1 : 1;
      const p = mouse.on ? { x: Math.max(-1, Math.min(1, ((mouse.x - r.left - r.width / 2) / 420) * f)), y: Math.max(-1, Math.min(1, ((r.top + r.height / 2 - mouse.y) / 340) * f)) } : undefined;
      const pic = a.frame(dt, px, p, calm.matches); if (c.width !== px || c.height !== px) c.width = c.height = px;
      const g = c.getContext("2d")!; g.clearRect(0, 0, px, px); g.drawImage(pic, 0, 0); drawn = true;
    };
    const off = near(c, paint); return () => { off(); a.dispose(); };
  }, [packed, size, pose, move, angle, hang]);
  const under = pose === "sit" ? 1 - FEET + 0.075 : 1 - FEET;
  const box: CSSProperties = { position: "relative", width: size, height: size * (1 - under), flex: "none", ...style };
  const art = <canvas ref={ref} aria-hidden style={{ position: "absolute", left: 0, width: size, height: size, pointerEvents: "none", ...(hang ? { top: -size * under, transform: "rotate(180deg)" } : { bottom: -size * under }) }} />;
  const press = () => { actor.current?.model.react(Math.random() < 0.4 ? "spin" : "greet"); onPress?.(); };
  return onPress || label ? <button type="button" aria-label={label} onClick={press} className={`buddy ${className ?? ""}`} style={box}>{art}</button> : <div onPointerDown={press} className={className} style={box}>{art}</div>;
}
