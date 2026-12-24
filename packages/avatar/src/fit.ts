import { Box3, Group, Matrix4, Mesh, Vector3 } from "three";
import type { Avatar } from "./catalog";
export { eyeGap } from "./catalog";

export function fitLayers(a: Avatar, hat: Group, top: number, side: number) {
  const closed = a.head && ![6, 8, 12, 21, 26, 28, 30, 31].includes(a.head);
  if ([12, 21, 26, 28, 31].includes(a.head)) {
    hat.position.y = top - 0.234;
  }
  if (closed) {
    hat.position.y = Math.max(hat.position.y, top - 0.087, a.head === 15 || a.head === 19 ? 0.79 : 0.685);
    hat.scale.x *= Math.max(1, side / 0.77) * (1 + Math.max(0, a.taper - 50) * 0.002);
  }
}

// Cache local boxes once. During animation project each moving prop into
// torso coordinates, then keep the inner edge clear of the body and boots.
export function gripFit(arm: Group, s: number, side: number, a: Avatar) {
  const slot = s < 0 ? "hand" : "offhand";
  const held = arm.getObjectByName(slot);
  if (!held) return;
  const local = new Box3(),
    matrix = new Matrix4(),
    box = new Box3();
  function measure(node: import("three").Object3D, base: Matrix4) {
    node.updateMatrix();
    const matrix = base.clone().multiply(node.matrix);
    if (node instanceof Mesh) {
      if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
      local.union(box.copy(node.geometry.boundingBox).applyMatrix4(matrix));
    }
    for (const child of node.children) measure(child, matrix);
  }
  measure(held, matrix);
  if (local.isEmpty()) return;
  // Flat props may sit above or ahead of the palm. Seat their lower
  // or rear edge inside the fingers before caching the clearance bounds.
  const palm = arm.getObjectByName("gloveMount")!.scale.x;
  const offset = new Vector3(
    0,
    Math.min(0, -0.151 + 0.143 * palm - local.min.y),
    Math.min(0, 0.057 + 0.163 * palm - local.min.z),
  );
  held.position.add(offset);
  local.translate(offset);
  const vertices: Vector3[] = [];
  for (const x of [local.min.x, local.max.x])
    for (const y of [local.min.y, local.max.y])
      for (const z of [local.min.z, local.max.z]) vertices.push(new Vector3(x, y, z));
  const point = new Vector3();
  return (present: boolean) => {
    held.visible = !present;
    if (present || (a.idle === 4 && slot === "hand" && a.hand === 5)) return;
    arm.updateMatrix();
    let push = 0;
    for (const p of vertices) {
      point.copy(p).applyMatrix4(arm.matrix);
      const clearance =
        point.y > 0.56 && a.head
          ? Math.max(side, 0.96)
          : Math.max(0.72, side) + (a.shoulders ? 0.285 : a.shirt ? 0.06 : 0.02);
      push = Math.max(push, clearance + (held.userData.sweep ?? 0) - s * point.x);
    }
    arm.position.x += s * push;
  };
}
