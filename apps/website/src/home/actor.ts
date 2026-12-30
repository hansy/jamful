import { renderer, rig } from "@jamful/avatar/engine";
import type { Avatar } from "@jamful/avatar";
let surface: ReturnType<typeof renderer> | null | undefined;
const gpu = () => (surface ??= (() => { try { return renderer(true); } catch { return null; } })());
/** Where the feet are in the box, from its top. */
export const ZOOM = 0.74, FEET = 0.5 + (1.66 * ZOOM) / 4;
export class Actor {
  model; angle: number; canvas = document.createElement("canvas");
  constructor(avatar: Avatar, public o: { move?: number; idle?: number; angle?: number; seed?: number } = {}) {
    this.model = rig({ ...avatar, move: o.move ?? 0, idle: o.idle ?? 0 }, true);
    this.angle = o.angle ?? 0.245;
    this.model.resume(o.seed ?? Math.random() * 5);
    for (let i = 0; i < 12; i++) this.model.update(0.03, this.angle, false);
  }
  frame(dt: number, px: number, pointer?: { x: number; y: number }, still = false) {
    const gl = gpu(); if (!gl) return this.canvas;
    if (!still) this.model.update(dt, this.angle, false, pointer);
    const big = Math.min(640, px * 2); gl.draw(this.model.world, big, big, ZOOM, -0.2);
    const c = this.canvas; if (c.width !== px || c.height !== px) c.width = c.height = px;
    const g = c.getContext("2d")!; g.clearRect(0, 0, px, px); g.imageSmoothingQuality = "high";
    g.drawImage(gl.canvas, 0, gl.canvas.height - big, big, big, 0, 0, px, px); return c;
  }
  dispose() { this.model.dispose(); }
}
