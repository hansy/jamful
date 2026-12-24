import { Box3, Group, Matrix4, Mesh, Object3D, Vector3, MathUtils } from "three";
import { eyeScale, type Avatar } from "./catalog";

const clamp = MathUtils.clamp;
const smooth = MathUtils.smoothstep;
const layers = ["shirt", "wear", "outer", "waist", "shoulders"];
type Volume = { mesh: Mesh; slot: string; box: Box3; indices?: number[] };
// Partition triangles rather than clipping a volume at a height. Each
// triangle contributes all three corners, including across a slice boundary.
const slices = new WeakMap<Mesh["geometry"], number[][]>();
function sections(mesh: Mesh) {
  const geometry = mesh.geometry;
  const cached = slices.get(geometry);
  if (cached) return cached;
  if (!geometry.boundingBox) geometry.computeBoundingBox();
  const { min, max } = geometry.boundingBox!;
  const attr = geometry.attributes.position,
    index = geometry.index;
  if (max.y - min.y < 0.16 || attr.count < 30) return;
  const groups = Array.from({ length: 6 }, () => new Set<number>());
  for (let i = 0; i < (index?.count ?? attr.count); i += 3) {
    const a = index ? index.getX(i) : i,
      b = index ? index.getX(i + 1) : i + 1,
      c = index ? index.getX(i + 2) : i + 2;
    const y = (attr.getY(a) + attr.getY(b) + attr.getY(c)) / 3;
    groups[clamp(Math.floor((6 * (y - min.y)) / (max.y - min.y)), 0, 5)].add(a).add(b).add(c);
  }
  const result = groups.filter((g) => g.size).map((g) => Array.from(g));
  slices.set(geometry, result);
  return result;
}
export type Contact = { a: string; b: string; box: Box3; kind: "overlap" | "gap" };

// All projections are in torso space. Neither camera yaw nor party placement
// changes which objects touch. Compound volumes retain holes between pieces.
function volumes(group: Object3D, slot = group.name) {
  const parts: Volume[] = [];
  group.traverse((mesh) => {
    if (!(mesh instanceof Mesh)) return;
    const bands = slot === "beard" ? sections(mesh) : undefined;
    if (bands) for (const indices of bands) parts.push({ mesh, slot, box: new Box3(), indices });
    else parts.push({ mesh, slot, box: new Box3() });
  });
  return parts;
}
function measure(parts: Volume[], inverse: Matrix4) {
  const local = new Matrix4();
  const p = new Vector3();
  for (const { mesh, box, slot, indices } of parts) {
    const geo = mesh.geometry;
    if (slot === "beard" || slot === "feet" || slot === "ears" || slot === "tail") {
      local.multiplyMatrices(inverse, mesh.matrixWorld);
      const attr = geo.attributes.position;
      box.makeEmpty();
      if (indices)
        for (const i of indices) box.expandByPoint(p.fromBufferAttribute(attr, i).applyMatrix4(local));
      else
        for (let i = 0; i < attr.count; i++)
          box.expandByPoint(p.fromBufferAttribute(attr, i).applyMatrix4(local));
      continue;
    }
    if (!geo.boundingBox) geo.computeBoundingBox();
    box.copy(geo.boundingBox!).applyMatrix4(local.multiplyMatrices(inverse, mesh.matrixWorld));
  }
}
function bounds(parts: Volume[]) {
  const result = new Box3();
  for (const p of parts) result.union(p.box);
  return result;
}

// Sample actual vertices in a common frame. Apply the same displacement to
// trim and fabric so a change of fit never pulls the two surfaces apart.
function visit(group: Object3D, inverse: Matrix4, edit: (p: Vector3) => void, write = false) {
  const point = new Vector3(),
    original = new Vector3();
  group.traverse((mesh) => {
    if (!(mesh instanceof Mesh)) return;
    const matrix = new Matrix4().multiplyMatrices(inverse, mesh.matrixWorld);
    const back = matrix.clone().invert();
    const source = mesh.geometry.getAttribute("position");
    let changed = false;
    for (let i = 0; i < source.count; i++) {
      point.fromBufferAttribute(source, i).applyMatrix4(matrix);
      original.copy(point);
      edit(point);
      if (!write || point.distanceToSquared(original) < 1e-12) continue;
      if (!changed) {
        // Reuse private tailored geometry. Templates in the shared cache are immutable.
        if (!mesh.userData.tailored) {
          mesh.geometry = mesh.geometry.clone();
          mesh.userData.tailored = true;
        }
        changed = true;
      }
      point.applyMatrix4(back);
      mesh.geometry.attributes.position.setXYZ(i, point.x, point.y, point.z);
    }
    if (changed) {
      mesh.geometry.computeBoundingBox();
      mesh.geometry.computeBoundingSphere();
      mesh.geometry.computeVertexNormals();
    }
  });
}

// Fit once before the spring rest poses are captured. Keep all authored
// attachments fixed and fade in corrections along the exposed length.
export function fitSurfaces(root: Group, hat: Group, a: Avatar) {
  root.updateWorldMatrix(true, true);
  const inverse = root.matrixWorld.clone().invert();
  const hair = root.getObjectByName("hair");
  const sockets = hat.getObjectsByProperty("name", "earpad");
  const cups = sockets.map((p) => {
    const parts = volumes(p);
    measure(parts, inverse);
    return bounds(parts);
  });
  if (hair && (a.head || a.glasses)) {
    const closed = !!a.head && ![6, 8, 12, 21, 26, 28, 30, 31].includes(a.head);
    const seat = hat.position.y;
    visit(
      hair,
      inverse,
      (p) => {
        if (closed) {
          const distance = Math.hypot((p.x - hat.position.x) / hat.scale.x, p.z);
          const cap = seat + 0.082 - 0.081 * smooth(distance, 0.28, 0.64);
          // A continuous soft ceiling avoids a flat cut across spikes and curls.
          if (p.y > cap - 0.09) p.y = cap - 0.09 * Math.exp(-(p.y - cap + 0.09) / 0.09);
        }
        for (const cup of cups) {
          const sign = Math.sign(cup.max.x + cup.min.x);
          const cy = (cup.max.y + cup.min.y) / 2,
            cz = (cup.max.z + cup.min.z) / 2;
          const weight = 1 - smooth(Math.hypot((p.y - cy) / 0.41, (p.z - cz) / 0.37), 0.66, 1.14);
          const inner = sign > 0 ? cup.min.x : -cup.max.x;
          p.x -= sign * weight * Math.max(0, sign * p.x - inner + 0.023);
        }
        const window = 1 - smooth(Math.abs(p.x), 0.35, 0.54);
        if (p.z > 0.28 && p.y > 0.05) {
          const top = 0.21 + 0.245 * eyeScale(a) + (a.glasses ? 0.065 : 0);
          p.y += window * smooth(p.z, 0.28, 0.49) * Math.max(0, top - p.y) * 0.9;
        }
      },
      true,
    );
  }
  const beard = root.getObjectByName("beard");
  if (beard && ![1, 9, 10].includes(a.beard)) {
    // A front depth profile is sampled in narrow horizontal strips. Bridge
    // neighbouring strips so even a thin strap or buckle produces a soft fold.
    const surface = new Float32Array(38);
    for (const layer of root.children) {
      if (!layers.includes(layer.name)) continue;
      visit(layer, inverse, (p) => {
        if (p.z < 0 || Math.abs(p.x) > 0.46) return;
        const bin = Math.round((beard.position.y - p.y) * 32);
        for (let j = Math.max(0, bin - 6); j <= Math.min(bin + 6, 37); j++)
          surface[j] = Math.max(surface[j], p.z - 0.006 * (j - bin) ** 2);
      });
    }
    if (surface.some((x) => x > 0)) {
      visit(
        beard,
        inverse,
        (p) => {
          const depth = clamp((beard.position.y - p.y) * 32, 0, 36.99);
          const j = Math.floor(depth);
          const front = MathUtils.lerp(surface[j], surface[j + 1], depth - j);
          const offset = front + 0.04 - p.z;
          if (offset > 0) p.z += smooth(depth, 0, 6) * 0.26 * Math.tanh(offset / 0.26);
        },
        true,
      );
    }
  }
}

// Resolve after animation, including moving subparts. Move the whole hand
// assembly and reconnect the elbow, never slide an object out of its grip.
export function constraints(root: Group, world: Group, arms: Group[], legs: Group[], a: Avatar) {
  const inverse = new Matrix4();
  const beard = root.getObjectByName("beard");
  const base = beard?.scale.y ?? 1;
  // Any new attachment on the torso automatically blocks hand travel.
  // Ignore unnamed construction helpers, joints and the hose of each arm.
  const obstacles = root.children
    .filter((n) => n.name && !arms.some((arm) => n === arm))
    .flatMap((n) => volumes(n));
  const boots = legs.map((n) => volumes(n));
  const body = volumes(root.children[0], "body");
  const hands = arms.map((arm, i) => {
    const held = arm.getObjectByName(i ? "offhand" : "hand");
    const glove = arm.getObjectByName("gloveMount")!;
    const decorations = arm.children.filter((n) => n.name === "gloves").flatMap((n) => volumes(n, "glove"));
    const grip = [...volumes(glove, "glove"), ...decorations];
    const prop = held ? volumes(held) : [];
    return { arm, held, grip, prop, assembly: [...prop, ...grip], sign: i ? 1 : -1 };
  });
  const facial = obstacles.filter((o) => o.slot === "beard");
  const headParts = obstacles.filter((o) => ["headMount", "ears", "eye", "glasses"].includes(o.slot));
  const freeHandWalls = [
    ...headParts,
    ...boots.flat(),
    ...body,
    ...obstacles.filter((o) => ["shirt", "outer", "wear", "waist"].includes(o.slot)),
  ];
  const barriers = [...body, ...obstacles, ...boots.flat()];
  const contacts: Contact[] = [];
  let release = 0;
  function refresh() {
    world.updateWorldMatrix(true, true);
    inverse.copy(root.matrixWorld).invert();
    measure(barriers, inverse);
    for (const hand of hands) {
      measure(hand.grip, inverse);
      if (hand.held?.visible) measure(hand.prop, inverse);
    }
  }
  function solve(dt: number, moving: boolean) {
    if (!headParts.length && !beard && !hands.some((h) => h.held?.visible)) return;
    if (beard) {
      beard.scale.y = base;
      beard.rotation.x = 0;
    }
    refresh();
    if (beard && facial.length) {
      let target = 0;
      for (const { box: b } of facial)
        for (const boot of boots)
          for (const { box } of boot) {
            const gap = Math.max(b.min.x - box.max.x, box.min.x - b.max.x);
            if (gap > 0.09 || box.min.z > b.max.z + 0.04 || box.max.y < b.min.y - 0.05) continue;
            const near = (1 - smooth(b.min.z - box.max.z, 0.025, 0.19)) * (1 - smooth(gap, 0, 0.09));
            target = Math.max(
              target,
              (near * (box.max.y + 0.028 - b.min.y)) / Math.max(0.1, beard.position.y - b.min.y),
            );
          }
      target = clamp(target, 0, 0.55);
      release = moving ? Math.max(target, release * Math.exp(-dt * 12)) : target;
      beard.scale.y = base * (1 - release * 0.8);
      beard.rotation.x = -release * 0.55;
      if (release) {
        beard.updateWorldMatrix(false, true);
        measure(facial, inverse);
      }
    }
    // A raised knee can reach the beard root in sitting and crouching
    // poses. Give the remaining space to the foot, preserving sole height.
    if (facial.length) {
      for (let i = 0; i < 2; i++) {
        const sign = i ? 1 : -1;
        const boot = boots[i];
        const leg = legs[i];
        for (let iteration = 0; iteration < 9; iteration++) {
          let out = 0,
            back = 0;
          for (const { box: b } of facial)
            for (const { box: w } of boot) {
              if (!b.intersectsBox(w)) continue;
              out = Math.max(out, (i ? b.max.x - w.min.x : w.max.x - b.min.x) + 0.012);
              back = Math.max(back, w.max.z - b.min.z + 0.012);
            }
          if (!out) break;
          const delta = back < out * 0.75 ? new Vector3(0, 0, -back) : new Vector3(sign * out, 0, 0);
          // Solve the two horizontal axes in the tilted torso frame.
          // Removing world Y after rotation alone loses clearance on a lean.
          const e = root.matrix.elements;
          delta.y = -(delta.x * e[1] + delta.z * e[9]) / Math.max(0.1, e[5]);
          delta.multiply(root.scale).applyQuaternion(root.quaternion);
          delta.y = 0;
          leg.position.add(delta.clampLength(0, 0.27));
          leg.updateWorldMatrix(false, true);
          measure(boot, inverse);
        }
      }
    }
    for (const hand of hands) {
      const { arm, sign, held, prop, grip } = hand;
      if (!held?.visible) {
        // A free hand may touch the torso. Keep fingertips outside rigid face
        // gear while waving, but leave two-handed activities in control.
        if (held || [3, 4, 6, 12].includes(a.idle)) continue;
        let push = 0;
        for (const { box } of grip)
          for (const { box: w } of freeHandWalls) {
            const overlap = Math.min(
              box.max.y - w.min.y,
              w.max.y - box.min.y,
              box.max.z - w.min.z,
              w.max.z - box.min.z,
            );
            if (overlap < -0.09 || box.min.x > w.max.x || box.max.x < w.min.x) continue;
            const distance = sign > 0 ? w.max.x - box.min.x : box.max.x - w.min.x;
            push = Math.max(push, distance * smooth(overlap, -0.09, 0.02));
          }
        arm.position.x += sign * Math.min(0.34, push);
        continue;
      }
      if (a.idle === 4 && sign < 0 && a.hand === 5) {
        // During a sip the cup must cross the silhouette. Route it in front.
        let forward = 0;
        for (const { box } of prop)
          for (const wall of barriers) {
            if (box.intersectsBox(wall.box)) forward = Math.max(forward, wall.box.max.z - box.min.z + 0.02);
          }
        arm.position.z += Math.min(0.48, forward);
        arm.updateWorldMatrix(false, true);
        continue;
      }
      let push = 0,
        advance = 0;
      // Slide forward around broad obstacles (antlers, tails) before
      // extending the arm sideways. Recheck the new pose for neighbours.
      for (let pass = 0; pass < 3; pass++) {
        let changed = false;
        for (const part of hand.assembly) {
          const b = part.box;
          const inner = sign > 0 ? b.min.x : -b.max.x;
          for (const wall of barriers) {
            const w = wall.box,
              edge = sign > 0 ? w.max.x : -w.min.x;
            if (edge + 0.022 <= inner + push) continue;
            if (sign > 0 ? w.min.x > b.max.x + push + 0.08 : w.max.x < b.min.x - push - 0.08) continue;
            const overlap = Math.min(
              b.max.y - w.min.y,
              w.max.y - b.min.y,
              b.max.z + advance - w.min.z,
              w.max.z - b.min.z - advance,
            );
            if (overlap < -0.07) continue;
            const reach = (edge + 0.022 - inner) * smooth(overlap, -0.07, 0);
            const front = (w.max.z + 0.022 - b.min.z) * smooth(overlap, -0.07, 0);
            if (front > advance && front < 0.53 && front - advance < reach - push) {
              advance = front;
              changed = true;
            } else if (reach > push) {
              push = reach;
              changed = true;
            }
          }
        }
        if (!changed) break;
      }
      if (push > 0 || advance > 0) {
        arm.position.z += advance;
        arm.position.x += sign * Math.min(0.69, push);
        arm.updateWorldMatrix(false, true);
      }
    }
  }
  function inspect(includeVolumes = true) {
    refresh();
    contacts.length = 0;
    const check = (a: string, b: string, x: Box3, y: Box3, attach = false) => {
      if (!attach && !x.intersectsBox(y)) return;
      const box = x.clone().intersect(y);
      if (attach && box.isEmpty()) contacts.push({ a, b, kind: "gap", box: x.clone().union(y) });
      if (
        !attach &&
        !box.isEmpty() &&
        Math.min(box.max.x - box.min.x, box.max.y - box.min.y, box.max.z - box.min.z) > 0.012
      )
        contacts.push({ a, b, kind: "overlap", box });
    };
    for (const hand of hands)
      if (hand.held?.visible) {
        check(hand.held.name, "glove", bounds(hand.prop), bounds(hand.grip), true);
        for (const part of hand.prop)
          for (const wall of barriers) check(part.slot, wall.slot, part.box, wall.box);
      }
    for (const part of facial)
      for (const boot of boots) for (const foot of boot) check("beard", "feet", part.box, foot.box);
    const head = obstacles.filter((o) => o.slot === "headMount");
    if (head.length && a.head && ![8, 30].includes(a.head))
      check("head", "body", bounds(head), bounds(body), true);
    return {
      contacts: contacts.slice(),
      volumes: includeVolumes
        ? [...barriers, ...hands.flatMap((h) => (h.held?.visible ? h.assembly : h.grip))].map((v) => ({
            slot: v.slot,
            box: v.box.clone(),
          }))
        : [],
    };
  }
  return { solve, inspect };
}
