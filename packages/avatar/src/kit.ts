import * as T from "three";
import { sweep } from "./surfaces";
import { size, tint, type Avatar, type Slot, options } from "./catalog";
export const cream = "#fff1cf",
  ink = "#352339",
  gold = "#ffa928",
  wood = "#874227",
  silver = "#c4c7da",
  leaf = "#228657";
type Mesh = T.Mesh<T.BufferGeometry, T.Material>;
type Args = [string, number, number, number, number, number, number];
export type Kit = {
  a: Avatar;
  low: boolean;
  side: number;
  top: number;
  root: T.Group;
  world: T.Group;
  hat: T.Group;
  attach: (parent: T.Group) => void;
  ball: (...p: Args) => Mesh;
  box: (...p: Args) => Mesh;
  rod: (c: string, x: number, y: number, z: number, r: number, h: number, ratio?: number) => Mesh;
  ring: (...p: Args) => Mesh;
  part: (geo: T.BufferGeometry, ...p: Args) => Mesh;
  shape: (id: string, build: () => T.BufferGeometry) => T.BufferGeometry;
};
export function tools(k: Kit) {
  const { a, low, attach, shape, part } = k;
  function group(parent: T.Group, x = 0, y = 0, z = 0, scale = 1) {
    const g = new T.Group();
    g.position.set(x, y, z);
    g.scale.setScalar(scale);
    parent.add(g);
    attach(g);
    return g;
  }
  function item(slot: Slot, parent = k.root, x = 0, y = 0, z = 0) {
    const g = group(parent, x, y, z, size(a, slot));
    g.name = slot;
    return { g, c: tint(a, slot), name: options[slot][a[slot]] };
  }
  function tube(points: number[][], c: string, x = 0, y = 0, z = 0) {
    // Paths are authored constants. Never cache a continuous slider value.
    const id = "curve" + JSON.stringify(points);
    return part(
      shape(id, () => sweep(points, low ? 10 : 24, low ? 6 : 10)),
      c,
      x,
      y,
      z,
      1,
      1,
      1,
    );
  }
  function hoop(c: string, x: number, y: number, z: number, w: number, h = w, d = w) {
    return k.ring(c, x, y, z, w, h, d).rotateX(-Math.PI / 2);
  }
  function gem(c: string, x: number, y: number, z: number, w: number, h = w, d = w) {
    return part(
      shape("crystal", () => new T.OctahedronGeometry()),
      c,
      x,
      y,
      z,
      w,
      h,
      d,
    );
  }
  function star(c: string, x: number, y: number, z: number, r: number, n = 5) {
    const geom = shape("star" + n, () => {
      const s = new T.Shape();
      for (let i = 0; i < n * 2; i++) {
        const t = (i * Math.PI) / n,
          v = i % 2 ? 0.48 : 1;
        s[i ? "lineTo" : "moveTo"](Math.sin(t) * v, Math.cos(t) * v);
      }
      s.closePath();
      return new T.ExtrudeGeometry(s, { depth: 0.16, bevelEnabled: false });
    });
    return part(geom, c, x, y, z, r, r, r);
  }
  return { ...k, group, item, tube, hoop, star, gem };
}
