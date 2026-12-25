import { fitSurfaces } from "./collision";
import { dress } from "./materials";
import { eyeGap, fitLayers, gripFit } from "./fit";

import { type Kit } from "./kit";
import { eye, facialFeatures } from "./face";
import { hats } from "./hats";
import { held } from "./gear";
import { clothing, limbGear } from "./clothing";
import { travel } from "./travel";
import { tint, size } from "./catalog";
import * as T from "three";
import { RoundedBoxGeometry } from "three/examples/jsm/geometries/RoundedBoxGeometry.js";
import { faceDepth } from "./face-sculpt";
import { proportion, eyeScale, colors, type Avatar } from "./catalog";
import { finish, sweep, limb, footwear } from "./surfaces";
const cream = "#fff1cf",
  ink = "#352339",
  gold = "#ffa928",
  leather = "#874227",
  silver = "#c4c7da";
const shapes = new Map<string, T.BufferGeometry>(),
  mats = new Map<string, T.Material>();
function cached(key: string, create: () => T.BufferGeometry) {
  if (!shapes.has(key)) shapes.set(key, create());
  return shapes.get(key)!;
}
export function make(a: Avatar, low = false) {
  function shape(id: string, build: () => T.BufferGeometry) {
    return cached((low ? "low:" : "high:") + id, build);
  }
  function material(color: string) {
    const key = String(low) + color;
    if (!mats.has(key)) mats.set(key, finish(color, low));
    return mats.get(key)!;
  }
  const world = new T.Group();
  const root = new T.Group(),
    base = colors[a.color];
  let accent = tint(a, "feet");
  world.add(root);
  const eyes: { socket: T.Group; pupil: T.Group; smile: T.Group }[] = [],
    limbs: ReturnType<typeof limb>[] = [];
  const width = proportion(a, "width"),
    height = proportion(a, "height");
  let parent = root;
  function link(leg: boolean) {
    const tube = limb(low, (leg ? 0.121 : 0.103) * proportion(a, "thickness"), leg);
    limbs.push(tube);
    const mesh = part(tube.geo, ink, 0, 0, 0, 1, 1, 1);
    mesh.frustumCulled = false;
  }

  function part(
    geo: T.BufferGeometry,
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
  ) {
    const o = new T.Mesh(geo, material(c));
    o.position.set(x, y, z);
    o.scale.set(w, h, d);
    o.castShadow = !low && Math.max(w, h, d) > 0.15;
    o.receiveShadow = !low && c !== cream && c !== "#ffffff";
    parent.add(o);
    return o;
  }
  type Args = [string, number, number, number, number, number, number];
  const ball = (...args: Args) =>
    part(
      shape("ball", () => new T.SphereGeometry(1, low ? 12 : 36, low ? 9 : 26)),
      ...args,
    );
  const box = (...args: Args) =>
    part(
      shape("box", () => new RoundedBoxGeometry(1, 1, 1, low ? 1 : 5, 0.23)),
      ...args,
    );
  const ring = (...args: Args) =>
    part(
      shape("ring", () => new T.TorusGeometry(1, 0.13, low ? 6 : 12, low ? 20 : 56)),
      ...args,
    ).rotateX(Math.PI / 2);
  const rod = (c: string, x: number, y: number, z: number, r: number, h: number, ratio = 1) =>
    part(
      shape("rod" + ratio, () => new T.CylinderGeometry(ratio, 1, 1, low ? 12 : 32)),
      c,
      x,
      y,
      z,
      r,
      h,
      r,
    );
  function joint(x: number, y: number, z: number) {
    const g = new T.Group();
    g.position.set(x, y, z);
    root.add(g);
    parent = g;
    return g;
  }
  const top = [0.96, 0.81, 0.89, 0.77, 0.78, 1, 0.998, 0.851, 0.847, 0.981][a.body];
  const side = [0.713, 0.86, 0.72, 0.78, 0.85, 0.61, 0.706, 0.811, 0.765, 0.714][a.body];
  const hat = new T.Group();
  const kit: Kit = {
    a,
    low,
    side,
    top,
    root,
    world,
    hat,
    attach: (to) => (parent = to),
    ball,
    box,
    rod,
    ring,
    shape,
    part,
  };
  function profile(y: number) {
    const bend = a.body === 0 ? -0.25 * y * y : a.body === 2 ? 0.36 * y * y : 0;
    const curve =
      a.body === 6
        ? 1 - y * 0.4
        : a.body === 7
          ? 1 - y * 0.21 + 0.4 * y * y
          : a.body === 8
            ? 1 + 0.49 * y * y
            : a.body === 9
              ? 0.81 + 0.89 * y * y
              : 1 + (a.body === 0 ? 0.19 : a.body === 5 ? 0.37 : 0.05) * y * y;
    return { bend, curve, horizontal: curve * (a.body === 2 ? 1 - 0.19 * y : 1) };
  }
  if (a.body === 1) {
    const geo = shape("gem", () => {
      const p = new T.Shape();
      for (let i = 0; i < 6; i++) {
        const t = (i * Math.PI) / 3;
        p[i ? "lineTo" : "moveTo"](0.72 * Math.cos(t), 0.72 * Math.sin(t));
      }
      p.closePath();
      return new T.ExtrudeGeometry(p, {
        depth: 0.68,
        bevelThickness: 0.15,
        bevelSize: 0.14,
        bevelSegments: low ? 2 : 6,
      }).center();
    });
    part(geo, base, 0, 0.05, 0, 1, 1, 1);
  } else if (a.body === 3) box(base, 0, 0.05, 0, 1.58, 1.45, 1.06);
  else {
    const geo = shape("body" + a.body, () => {
      const g = new T.SphereGeometry(1, low ? 18 : 56, low ? 12 : 40),
        p = g.attributes.position;
      for (let i = 0; i < p.count; i++) {
        const y = p.getY(i),
          { bend, curve, horizontal } = profile(y);
        p.setXYZ(i, p.getX(i) * horizontal + bend, y, p.getZ(i) * curve);
      }
      g.computeVertexNormals();
      return g;
    });
    part(geo, base, 0, 0.05, 0, side, top - 0.05, 0.62);
  }
  const body = root.children[0] as T.Mesh;
  if (a.taper !== 50) {
    const geo = body.geometry.clone();
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) p.setX(i, p.getX(i) * (1 + p.getY(i) * (proportion(a, "taper") - 1)));
    p.needsUpdate = true;
    geo.computeVertexNormals();
    body.geometry = geo;
  }
  const coatKey = "coat" + low + base + a.finish;
  if (!mats.has(coatKey)) mats.set(coatKey, finish(base, low, a.finish));
  body.material = mats.get(coatKey)!;
  const legs: T.Group[] = [],
    arms: T.Group[] = [];
  for (const s of [-1, 1]) {
    parent = root;

    const ex = s * eyeGap(a),
      ey = 0.21;
    // Seat each eye on the local tangent of the cheek, including asymmetric
    // profiles and tapered bodies. Recess the sclera slightly at the join.
    const slopeX = (faceDepth(kit, ex + 0.01, ey) - faceDepth(kit, ex - 0.01, ey)) * 50;
    const slopeY = (faceDepth(kit, ex, ey + 0.01) - faceDepth(kit, ex, ey - 0.01)) * 50;
    const z = faceDepth(kit, ex, ey) - 0.019 * Math.min(1, eyeScale(a));
    const socket = joint(ex, ey, z);
    socket.name = "eye";
    socket.rotation.y = T.MathUtils.clamp(-Math.atan(slopeX), -0.46, 0.46);
    socket.rotation.x = T.MathUtils.clamp(Math.atan(slopeY), -0.36, 0.36);
    const pupil = new T.Group();
    socket.add(pupil);
    const smile = joint(ex, ey, z);
    smile.rotation.copy(socket.rotation);
    const arc = part(
      shape("happy-lid", () =>
        sweep(
          [
            [-0.16, -0.032, 0.089, 0.018],
            [-0.085, 0.044, 0.107, 0.031],
            [0, 0.075, 0.114, 0.035],
            [0.085, 0.044, 0.107, 0.031],
            [0.16, -0.032, 0.089, 0.018],
          ],
          low ? 10 : 24,
          low ? 6 : 10,
        ),
      ),
      ink,
      0,
      0,
      0,
      1,
      1,
      1,
    );
    arc.castShadow = false;
    smile.visible = false;
    parent = socket;
    eyes.push({ socket, pupil, smile });
    eye(kit, s, pupil);
    socket.scale.setScalar(eyeScale(a));
    // Thin sockets still need to project through the cheek surface.
    socket.scale.z = Math.max(0.56, socket.scale.z);
    parent = world;
    link(true);
    const leg = joint(s * 0.34, -0.54, 0);
    world.add(leg);
    legs.push(leg);
    leg.name = "feet";
    accent = tint(a, "feet");
    const boot = [accent, cream, silver, cream, "#54424a", accent][a.feet] ?? accent;
    const sole = [ink, cream, ink, accent, leather, ink][a.feet] ?? ink;
    const shoe = (kind: "upper" | "sole" | "cuff", color: string) =>
      part(
        shape(kind, () => footwear(kind, low)),
        color,
        0,
        0,
        0,
        1,
        1,
        1,
      );
    shoe("sole", sole);
    shoe("upper", boot);
    if (a.feet === 5) rod(boot, 0, -0.345, -0.024, 0.235, 0.28);
    const cuff = shoe("cuff", accent);
    if (a.feet === 5) cuff.position.y = 0.172;
    if (a.feet === 1) {
      rod(accent, 0, -0.332, -0.024, 0.257, 0.195);
      box(cream, 0, -0.328, 0.231, 0.204, 0.085, 0.04);
    }
    if (a.feet === 2) {
      ball(silver, 0, -0.71, 0.41, 0.29, 0.177, 0.23);
      ball(accent, s * 0.263, -0.48, 0, 0.064, 0.13, 0.13);
    }
    if (a.feet === 4) {
      for (let i = -1; i <= 2; i++) box(ink, 0, -0.878, i * 0.185, 0.594, 0.104, 0.106);
      rod(leather, 0, -0.353, 0, 0.291, 0.139);
    }
    if (a.feet === 0) {
      box("#592a21", 0, -0.523, 0.238, 0.41, 0.106, 0.058);
      box(gold, 0, -0.514, 0.274, 0.206, 0.139, 0.052);
      box(leather, 0, -0.514, 0.302, 0.114, 0.066, 0.01);
    } else
      for (let j = 0; j < 2; j++) box(sole, 0, -0.527 - j * 0.057, 0.294 + j * 0.143, 0.235, 0.038, 0.052);
    if (!low) {
      for (let j = -4; j <= 4; j++) {
        const t = j * 0.313;
        ball("#ffcb86", 0.277 * Math.sin(t), -0.369, 0.269 * Math.cos(t) - 0.025, 0.019, 0.007, 0.01);
      }
      for (let j = 0; j < 5; j++) box(sole, 0, -0.923, -0.2 + 0.15 * j, 0.49, 0.033, 0.081);
    }
    parent = root;
    link(false);
    const arm = joint(s * (side - 0.1), -0.06, 0);
    arms.push(arm);

    const glove = new T.Group();

    glove.name = "gloveMount";
    const gloveScale = (0.5 + 0.5 * size(a, "gloves")) * proportion(a, "palmSize");
    glove.scale.setScalar(gloveScale);
    glove.position.set(s * 0.554 * (1 - gloveScale), -0.151 * (1 - gloveScale), 0.057 * (1 - gloveScale));
    arm.add(glove);
    parent = glove;
    rod("#f6d6a7", s * 0.39, -0.125, 0.04, 0.167, 0.094).rotateZ(s * 1.27);
    ball(tint(a, "gloves"), s * 0.558, -0.15, 0.055, 0.205, 0.218, 0.202);
    if (!low)
      for (let j = -1; j <= 1; j++)
        ball(tint(a, "gloves"), s * 0.607, -0.146 + j * 0.096, 0.154, 0.136, 0.093, 0.101);
    ball(tint(a, "gloves"), s * 0.456, -0.075, 0.225, 0.098, 0.126, 0.095);
    parent = arm;
    if (s < 0 ? a.hand : a.offhand) held(kit, arm, s);
    limbGear(kit, arm, leg, s);
  }
  root.add(hat);
  hat.name = "headMount";
  parent = hat;
  accent = tint(a, "head");
  hat.position.set(a.body === 0 ? -0.1 : a.body === 2 ? 0.14 : 0, top - 0.155, 0);
  if (a.body === 3 && a.head > 0 && a.head !== 6 && a.head !== 8) hat.position.y += 0.1;
  fitLayers(a, hat, top, side);
  hats(kit);
  facialFeatures(kit);
  clothing(kit);
  const updateTravel = travel(kit, arms);

  fitSurfaces(root, hat, a);
  dress(world, body, low);
  const grips = arms.map((arm, i) => gripFit(arm, i ? 1 : -1, side, a));
  return {
    world,
    root,
    updateTravel,
    grips,
    hatRest: hat.position.y,
    arms,
    legs,
    eyes,
    hat,
    limbs,
    width,
    height,
    side,
    dispose() {
      world.traverse((node) => {
        if (node instanceof T.Mesh && node.userData.tailored) node.geometry.dispose();
      });
      if (a.taper !== 50) body.geometry.dispose();
      for (const tube of limbs) tube.geo.dispose();
    },
  };
}
