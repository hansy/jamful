import { test, expect } from "bun:test";
import { Box3, Vector3 } from "three";
import { normalize, options, proportion } from "./src/catalog";
import { combine } from "./src/collection";
import { rig } from "./src/motion";

test("hand and foot proportions survive storage, equipment swaps and a locked limb shuffle", () => {
  const a = normalize({ palmSize: 0, footSize: 100 });
  const restored = normalize(JSON.parse(JSON.stringify({ ...a, feet: 7, gloves: 4 })));
  const next = combine(restored, normalize({ feet: 3, gloves: 2 }), ["limbs"]);
  expect(proportion(next, "palmSize")).toBeCloseTo(0.82);
  expect(proportion(next, "footSize")).toBeCloseTo(1.15);
  expect(next.feet).toBe(3);
  expect(next.gloves).toBe(2);
});

test("all boot styles grow around the planted sole and keep the same ground contact", () => {
  for (let feet = 0; feet < options.feet.length; feet++) {
    const widths = [];
    for (const footSize of [0, 50, 100]) {
      const actor = rig(normalize({ footSize, feet, legLength: footSize, height: 100 - footSize }), true);
      actor.update(0.016, 0, true);
      actor.world.updateMatrixWorld(true);
      const [left, right] = actor.world.children.filter((o) => o.name === "feet");
      for (const boot of [left, right]) {
        const y = boot.localToWorld(new Vector3(0, -0.94, 0)).y;
        expect(y).toBeCloseTo(-1.48, 5);
      }
      expect(right.position.x - left.position.x).toBeGreaterThan(0.62 * left.scale.x);
      widths.push(left.scale.x);
      actor.dispose();
    }
    expect(widths[0]).toBeLessThan(widths[1]);
    expect(widths[1]).toBeLessThan(widths[2]);
  }
});

test("small palms keep a grip on a large folding map in either hand", () => {
  for (const low of [true, false])
    for (const palmSize of [0, 100])
      for (let gloves = 0; gloves < options.gloves.length; gloves++) {
        const actor = rig(
          normalize({
            gloves,
            palmSize,
            hand: 51,
            offhand: 51,
            handSize: 100,
            offhandSize: 100,
            armLength: 100 - palmSize,
            move: 7,
            choice_hand_51_0: 1,
            choice_offhand_51_0: 1,
          }),
          low,
        );
        for (let j = 0; j < 16; j++) {
          actor.update(0.034, Math.sin(j * 0.28) * 2, false);
          actor.world.updateMatrixWorld(true);
          for (const slot of ["hand", "offhand"]) {
            const held = actor.world.getObjectByName(slot)!;
            const palm = held.parent!.getObjectByName("gloveMount")!;
            expect(new Box3().setFromObject(held).intersectsBox(new Box3().setFromObject(palm))).toBe(true);
          }
        }
        actor.dispose();
      }
});
