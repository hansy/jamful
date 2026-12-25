import * as T from "three";

type Axis = "x" | "y" | "z";
type Flex = {
  pivot: [number, number, number];
  axis?: Axis;
  length?: number;
  strength: number;
  rate: number;
  wind?: number;
  radial?: boolean;
  twitch?: number;
  rotation?: Axis;
  mode: "bend" | "swing" | "level";
};
const bindings = new WeakMap<T.Object3D, Flex>();
export function flex(node: T.Object3D, settings: Flex) {
  bindings.set(node, settings);
}
const clamp = (x: number) => T.MathUtils.clamp(x, -1, 1);
export function springAxis(rate: number, damping = 0.56) {
  let position = 0,
    velocity = 0;
  return (goal: number, dt: number, reset = false) => {
    if (reset) return (position = velocity = 0);
    const steps = Math.max(1, Math.ceil(dt * 100));
    for (let i = 0; i < steps; i++) {
      velocity += (((goal - position) * rate - 2 * damping * velocity) * rate * dt) / steps;
      position += (velocity * dt) / steps;
    }
    return position;
  };
}

// Bake two displacement bases in mesh space. Neighbouring panels share a
// coordinate frame, even if their authored positions/scales are different.
// Never edit a cached mesh, or a thumbnail/another player will flex with it.
function bend(
  node: T.Object3D,
  origin: T.Vector3,
  axis: Axis,
  length: number,
  radial: boolean,
  cleanup: (() => void)[],
) {
  const inverse = node.matrixWorld.clone().invert();
  const updates: ((x: number, y: number, tipX: number, tipY: number) => void)[] = [];
  node.traverse((child) => {
    if (!(child instanceof T.Mesh)) return;
    for (let p: T.Object3D | null = child; p && p !== node; p = p.parent) if (bindings.has(p)) return;
    const original = child.geometry as T.BufferGeometry;
    const attr = original.getAttribute("position");
    const matrix = inverse.clone().multiply(child.matrixWorld);
    const local = new T.Matrix3().setFromMatrix4(matrix).invert();
    const a = new T.Vector3(axis === "x" ? 0 : 1, axis === "x" ? 1 : 0, 0).applyMatrix3(local);
    const b = new T.Vector3(0, axis === "z" ? 1 : 0, axis === "z" ? 0 : 1).applyMatrix3(local);
    const pt = new T.Vector3();
    const weight = new Float32Array(attr.count);
    const tipWeight = new Float32Array(attr.count);
    let active = false;
    for (let i = 0; i < attr.count; i++) {
      pt.fromBufferAttribute(attr, i).applyMatrix4(matrix).sub(origin);
      const t = Math.max(0, (radial ? Math.hypot(pt.x + origin.x, pt.z) - origin.x : pt[axis]) / length);
      weight[i] = Math.abs(length) * (t < 1 ? t * t : 1);
      tipWeight[i] = weight[i] * Math.min(1, t) * 0.7;
      if (weight[i] > 0.0001) active = true;
    }
    if (!active) return;
    const copy = original.clone();
    child.geometry = copy;
    const dest = copy.getAttribute("position") as T.BufferAttribute;
    dest.setUsage(T.DynamicDrawUsage);
    const base = attr.array,
      out = dest.array;
    const normals = copy.getAttribute("normal") as T.BufferAttribute | undefined;
    const oldNormals = original.getAttribute("normal")?.array;
    const grad = new T.Vector3()
      .setComponent(axis === "x" ? 0 : axis === "y" ? 1 : 2, 1)
      .applyMatrix3(new T.Matrix3().setFromMatrix4(matrix).transpose())
      .multiplyScalar(2 / length);
    updates.push((x, y, tipX, tipY) => {
      if (x === 0 && y === 0 && tipX === 0 && tipY === 0) {
        out.set(base);
        dest.needsUpdate = true;
        if (normals && oldNormals) {
          normals.array.set(oldNormals);
          normals.needsUpdate = true;
        }
        if (copy.boundingBox) copy.computeBoundingBox();
        copy.boundingSphere = null;
        return;
      }
      const tx = a.x * tipX + b.x * tipY,
        ty = a.y * tipX + b.y * tipY,
        tz = a.z * tipX + b.z * tipY;
      const dx = a.x * x + b.x * y,
        dy = a.y * x + b.y * y,
        dz = a.z * x + b.z * y;
      for (let i = 0, j = 0; i < weight.length; i++, j += 3) {
        const w = weight[i];
        const end = tipWeight[i];
        out[j] = base[j] + dx * w + tx * end;
        out[j + 1] = base[j + 1] + dy * w + ty * end;
        out[j + 2] = base[j + 2] + dz * w + tz * end;
        // Inverse transpose of the bend shear keeps highlights on moving folds.
        if (normals && oldNormals && !radial && w > 0) {
          const d = Math.sqrt(w / Math.abs(length));
          const dot =
            d *
            (oldNormals[j] * (dx + tx * d) +
              oldNormals[j + 1] * (dy + ty * d) +
              oldNormals[j + 2] * (dz + tz * d));
          normals.setXYZ(
            i,
            oldNormals[j] - grad.x * dot,
            oldNormals[j + 1] - grad.y * dot,
            oldNormals[j + 2] - grad.z * dot,
          );
        }
      }
      if (normals && !radial) normals.needsUpdate = true;
      dest.needsUpdate = true;
      if (copy.boundingBox) copy.computeBoundingBox();
      copy.boundingSphere = null;
    });
    cleanup.push(() => {
      child.geometry = original;
      copy.dispose();
    });
  });
  return (x: number, y: number, tx: number, ty: number) => {
    for (const update of updates) update(x, y, tx, ty);
  };
}

export function secondary(world: T.Group, low: boolean) {
  const cleanup: (() => void)[] = [];
  let clock = 0;
  const drivers: ((dt: number, spin: number, wind: number, reset: boolean) => void)[] = [];
  const local = new T.Matrix4();
  const frame = new T.Matrix4();
  world.updateMatrixWorld(true);
  world.traverse((node) => {
    const spec = bindings.get(node);
    if (!spec) return;
    const { mode, axis = "y", length = 1, rate, strength, rotation } = spec;
    const pivot = new T.Vector3(...spec.pivot);
    // Bound travel towards the fitted surface. Preserve the authored relief
    // between neighbouring locks instead of flattening them against one plane.
    let slot: T.Object3D | null = node;
    while (slot && !slot.name) slot = slot.parent;
    const lower = slot?.name === "beard" ? -0.018 / Math.max(0.01, Math.abs(length)) : -Infinity;
    const upper =
      slot?.name === "capePanel" || slot?.name === "scarfEnds"
        ? 0.045 / Math.max(0.01, Math.abs(length))
        : Infinity;
    const limitDepth = (value: number) => T.MathUtils.clamp(value, lower, upper);
    const apply = mode === "bend" ? bend(node, pivot, axis, length, !!spec.radial, cleanup) : null;
    const base = node.quaternion.clone(),
      rest = node.position.clone();
    const anchor = pivot.clone().multiply(node.scale).applyQuaternion(base).add(rest);
    const offset = pivot.clone().multiply(node.scale);
    const x = springAxis(rate),
      y = springAxis(rate * 0.91);
    const tipX = springAxis(rate * 1.6, 0.61),
      tipY = springAxis(rate * 1.52, 0.61);
    const phase = drivers.length * 2.39996;
    const pos = new T.Vector3(),
      previous = new T.Vector3(),
      up = new T.Vector3();
    const delta = new T.Quaternion(),
      angles = new T.Euler();
    let ready = false,
      lastX = 0,
      lastY = 0,
      lastTX = 0,
      lastTY = 0;
    drivers.push((dt, spin, wind, reset) => {
      frame.multiplyMatrices(local, node.parent!.matrixWorld);
      pos.copy(anchor).applyMatrix4(frame);
      const vx = ready ? (pos.x - previous.x) / dt : 0,
        vy = ready ? (pos.y - previous.y) / dt : 0,
        vz = ready ? (pos.z - previous.z) / dt : 0;
      previous.copy(pos);
      ready = !reset;
      up.set(0, 1, 0).transformDirection(frame.invert()).applyQuaternion(delta.copy(base).invert());
      const twitch = spec.twitch
        ? spec.twitch * Math.pow(Math.max(0, Math.cos(clock * 1.35 + spec.twitch * 1.83)), 180)
        : 0;
      const breeze = (spec.wind ?? 0) * wind + twitch;
      const drag = clamp(-spin * 0.15 - vx * 0.82 - vy * Math.sin(phase) * 0.35);
      const gravity = mode === "level" ? 1 / Math.max(0.01, strength) : Math.sign(length) * 0.9;
      const tx = axis === "x" ? -vy * 0.74 + drag * 0.42 : drag + gravity * up.x;
      const ty = axis === "z" ? -vy * 0.64 : -vz * 0.75 - vy * 0.42 + gravity * up.z;
      const dx = strength * clamp(x(clamp(tx + breeze), dt, reset));
      const dy = limitDepth(
        strength * clamp(y(clamp(ty + breeze * 0.48), dt, reset)) * (mode === "level" ? 1 : 0.64),
      );
      if (apply) {
        const tx = low ? 0 : strength * clamp(tipX(dx / Math.max(strength, 0.001), dt, reset)) - dx;
        const ty = low
          ? 0
          : limitDepth(strength * clamp(tipY(dy / Math.max(strength, 0.001), dt, reset))) - dy;
        if (
          reset ||
          Math.abs(dx - lastX) + Math.abs(dy - lastY) + Math.abs(tx - lastTX) + Math.abs(ty - lastTY) >
            (low ? 0.003 : 0.00015)
        ) {
          apply(dx, dy, tx, ty);
          lastTX = tx;
          lastTY = ty;
          lastX = dx;
          lastY = dy;
        }
      } else {
        if (rotation) {
          angles.set(0, 0, 0);
          angles[rotation] = dx;
        } else if (axis === "x") angles.set(0, -dy, dx);
        else if (axis === "z") angles.set(-dy, dx, 0);
        else angles.set(dy * Math.sign(length), 0, -dx * Math.sign(length));
        node.quaternion.copy(base).multiply(delta.setFromEuler(angles));
        node.position.copy(offset).applyQuaternion(node.quaternion).negate().add(anchor);
      }
    });
  });
  let elapsed = 0;
  return {
    update(dt: number, spin: number, time: number, moving: boolean) {
      elapsed += dt;
      if (!drivers.length) return;
      if (moving && (elapsed <= 0 || (low && elapsed < 1 / 32))) return;
      world.updateMatrixWorld(true);
      local.copy(world.matrixWorld).invert();
      clock = time;
      const wind = 0.3 * Math.sin(time * 1.71) + 0.17 * Math.sin(time * 3.73) + 0.09 * Math.sin(time * 6.13);
      for (const drive of drivers) drive(Math.max(0.001, elapsed), spin, wind, !moving);
      elapsed = 0;
    },
    dispose() {
      for (const fn of cleanup) fn();
    },
  };
}
