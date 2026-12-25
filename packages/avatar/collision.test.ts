import { expect, test } from "bun:test";
import { Box3, Mesh, Vector3 } from "three";
import { fitCase, sweepPose } from "./src/fit-cases";
import { rig } from "./src/motion";

test("the pilot's cushions stay connected and the fringe clears the pupil area", () => {
  for (const low of [true, false]) {
    const actor = rig(fitCase(0), low);
    const root = actor.world.children[0];
    const cups = root.getObjectsByProperty("name", "earpad");
    expect(cups).toHaveLength(2);
    const eye = root.getObjectsByProperty("name", "eye");
    const hair = root.getObjectByName("hair")!;
    const p = new Vector3();
    for (let j = 0; j <= 16; j++) {
      sweepPose(actor, j);
      expect(actor.inspect(false).contacts).toEqual([]);
      for (const pad of cups) {
        const link = root.getObjectsByProperty("name", "earpadLink")[cups.indexOf(pad)];
        expect(new Box3().setFromObject(pad, true).intersectsBox(new Box3().setFromObject(link, true))).toBe(
          true,
        );
      }
      // Test the actual vertices in local eye coordinates, independently of
      // the collision report. Ignore the intended contact along the eyebrow.
      let covered = false;
      for (const socket of eye) {
        const inv = socket.matrixWorld.clone().invert();
        hair.traverse((h) => {
          if (!(h instanceof Mesh)) return;
          const pos = h.geometry.attributes.position;
          const m = inv.clone().multiply(h.matrixWorld);
          for (let i = 0; i < pos.count; i++) {
            p.fromBufferAttribute(pos, i).applyMatrix4(m);
            if (p.z > 0.04 && Math.abs(p.x) < 0.125 && Math.abs(p.y) < 0.145) covered = true;
          }
        });
      }
      expect(covered).toBe(false);
    }
    actor.dispose();
  }
});
test("sitting, wide beards, ear clearance, oversized gloves and drinking stay fitted", () => {
  for (const low of [true, false])
    for (const id of [7, 77, 339, 654, 727, 813, 850, 941, 980]) {
      const a = fitCase(id);
      const actor = rig(a, low);
      for (let frame = 0; frame <= 16; frame++) {
        sweepPose(actor, frame);
        expect(actor.inspect(false).contacts, "case " + id + " frame " + frame + " compact " + low).toEqual(
          [],
        );
      }
      actor.dispose();
    }
}, 30000);
test("inspection flags a deliberately displaced grip and restores the original pose", () => {
  const actor = rig(fitCase(0));
  actor.update(0, 0, true);
  const held = actor.world.getObjectByName("hand")!;
  const rest = held.position.clone();
  held.position.x -= 4;
  expect(actor.inspect(false).contacts.some((c) => c.kind === "gap" && c.b === "glove")).toBe(true);
  held.position.copy(rest);
  expect(actor.inspect(false).contacts).toHaveLength(0);
  actor.dispose();
});
