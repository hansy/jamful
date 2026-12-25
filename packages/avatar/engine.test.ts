import { Mesh, Box3 } from "three";
import { test, expect } from "bun:test";
import { adjustable, choiceKey, normalize, outfits } from "./src/catalog";
import { rig } from "./src/motion";

test("only validated parameters survive migration", () => {
  const a = normalize({ ...outfits.Wizard, seed: 17, height: 150, body: -1, trim: NaN });
  expect(a.height).toBe(100);
  expect(a.trim).toBe(3);
  expect(a.body).toBe(0);
  expect(normalize(JSON.parse(JSON.stringify(a)))).toEqual(a);
});
test("both detail levels animate all outfits without nonfinite transforms or surfaces", () => {
  for (const low of [false, true])
    for (const outfit of Object.values(outfits)) {
      const model = rig(normalize({ ...outfit, width: 100, height: 0 }), low);
      for (let i = 0; i < 5; i++) model.update(1 / 30, i * 0.15, false, { x: 1, y: -1 });
      model.world.updateMatrixWorld(true);
      model.world.traverse((node) => {
        expect(node.matrixWorld.elements.every(Number.isFinite)).toBe(true);
        if ("geometry" in node) {
          const g = node.geometry as import("three").BufferGeometry;
          expect(g.attributes.position.array.every(Number.isFinite)).toBe(true);
        }
      });
      model.dispose();
    }
});
test("movement responds to input and reduced motion freezes the pose", () => {
  const model = rig(normalize(outfits.Wizard));
  function pose(still: boolean, x: number) {
    for (let i = 0; i < 10; i++) model.update(0.03, 0.26, still, { x, y: 0 });
    model.world.updateMatrixWorld(true);
    const result: number[] = [];
    model.world.traverse((node) => result.push(...node.matrixWorld.elements));
    return result;
  }
  expect(pose(false, -1)).not.toEqual(pose(false, 1));
  expect(pose(true, -1)).toEqual(pose(true, 1));
  model.dispose();
});

test("reactions move the same seeded rig differently and stop under reduced motion", () => {
  const a = normalize({ ...outfits.Wizard, move: 0, seed: 48 });
  function run(reaction: "greet" | "spin" | "save" | undefined, still: boolean) {
    const actor = rig(a);
    if (reaction) actor.react(reaction);
    for (let step = 0; step < 18; step++) actor.update(1 / 50, 0.2, still);
    actor.world.updateMatrixWorld(true);
    const result: number[] = [];
    actor.world.traverse((o) => result.push(...o.matrixWorld.elements));
    actor.dispose();
    return result;
  }
  const resting = run(undefined, true),
    idle = run(undefined, false);
  expect(run(undefined, false)).toEqual(idle);
  for (const event of ["greet", "spin", "save"] as const) {
    expect(run(event, false)).not.toEqual(idle);
    expect(run(event, true)).toEqual(resting);
  }
});

test("switching outfits keeps the gait phase", () => {
  const a = normalize(outfits.Wizard);
  const before = rig(a),
    after = rig({ ...a, color: 1 });
  for (let i = 0; i < 22; i++) before.update(0.025, 0.18, false);
  after.resume(before.elapsed);
  before.update(0.025, 0.18, false);
  after.update(0.025, 0.18, false);
  for (const i of [1, 2]) {
    expect(before.world.children[i].position.toArray()).toEqual(after.world.children[i].position.toArray());
  }
  before.dispose();
  after.dispose();
});

test("moving gear clears the torso even with short arms and large weapons", () => {
  for (let i = 0; i < 52; i++) {
    const a = normalize({
      body: i % 10,
      head: i % 3 ? 1 : 9,
      move: i % 15,
      armLength: 0,
      width: 100,
      hand: i,
      offhand: 52 - i === 52 ? 1 : 52 - i,
      handSize: 100,
      offhandSize: 100,
      seed: 35 + i,
    });
    const actor = rig(a, true);
    actor.react("greet");
    for (let step = 0; step < 24; step++) {
      actor.update(0.078, 0.33, false);
      for (const key of ["hand", "offhand"]) {
        const gear = actor.world.getObjectByName(key);
        if (!gear) continue;
        const arm = gear.parent!;
        for (const mesh of gear.children) {
          if (!(mesh instanceof Mesh)) continue;
          const bounds = mesh.geometry.boundingBox
            .clone()
            .applyMatrix4(mesh.matrix)
            .applyMatrix4(gear.matrix)
            .applyMatrix4(arm.matrix);
          expect(key === "hand" ? -bounds.max.x : bounds.min.x, key + " " + i).toBeGreaterThan(0.69);
        }
      }
    }
    actor.dispose();
  }
});
test("props stow conflicting equipment without changing the outfit", () => {
  const a = normalize({ hand: 1, offhand: 6, idle: 3 });
  const actor = rig(a);
  actor.update(0.05, 0, false);
  expect(actor.world.getObjectByName("hand")?.visible).toBe(false);
  expect(actor.world.getObjectByName("offhand")?.visible).toBe(false);
  actor.dispose();
  const idle = rig({ ...a, idle: 0 });
  idle.update(0.05, 0, false);
  expect(idle.world.getObjectByName("hand")?.visible).toBe(true);
  expect(idle.world.getObjectByName("offhand")?.visible).toBe(true);
  idle.dispose();
});

test("layered outfits keep attachments on the head and in both grips through turns", () => {
  // Deterministic samples so a failure can be reproduced from the outfit number.
  for (let i = 0; i < 120; i++) {
    const props = normalize({
      seed: i + 1,
      body: i % 10,
      head: 1 + (i % 40),
      hair: 1 + ((i * 3) % 10),
      beard: 1 + (i % 12),
      mustache: 1 + ((i * 2) % 7),
      wear: 1 + ((i * 7) % 12),
      shirt: 1 + ((i * 11) % 30),
      outer: 1 + (i % 5),
      shoulders: 1 + (i % 5),
      back: 1 + (i % 20),
      hand: 1 + (i % 51),
      offhand: 1 + ((i * 5) % 51),
      gloves: i % 6,
      feet: i % 20,
      taper: (i % 3) * 50,
      width: (i % 2) * 100,
      armLength: i % 2 ? 0 : 100,
      eyeSize: 100,
      spacing: 0,
    });
    for (const k of adjustable) {
      props[choiceKey(props, k, 0)] = Math.floor(i / 7) % 3;
      props[choiceKey(props, k, 1)] = i % 3;
    }
    const actor = rig(props, i % 2 === 0);
    actor.react(i % 2 ? "spin" : "greet");
    const root = actor.world.children[0];
    for (let j = 0; j < 8; j++) {
      actor.update(0.08, j * 0.67, false);
      actor.world.updateMatrixWorld(true);
      const head = new Box3().setFromObject(root.children[0]);
      const hat = new Box3().setFromObject(root.getObjectByName("headMount")!);
      expect(head.intersectsBox(hat), "headwear " + i).toBe(true);
      for (const key of ["hand", "offhand"]) {
        const prop = root.getObjectByName(key)!;
        const grip = prop.parent!.getObjectByName("gloveMount")!;
        const held = new Box3().setFromObject(prop);
        const glove = new Box3().setFromObject(grip);
        expect(held.intersectsBox(glove), key + " grip " + i).toBe(true);
      }
    }
    actor.dispose();
  }
}, 30000);

test("a preview inherits the current lean, gaze and reaction without restarting them", () => {
  const a = normalize(outfits.Wizard);
  const before = rig(a);
  const after = rig({ ...a, color: 1 });
  const pointer = { x: 0.75, y: -0.5 };
  for (let i = 0; i < 160; i++) before.update(1 / 60, 0.25, false, pointer);
  before.react("greet");
  for (let i = 0; i < 12; i++) before.update(1 / 60, 0.25, false, pointer);
  after.resume(before.pose());
  for (let i = 0; i < 24; i++) {
    for (const model of [before, after]) model.update(1 / 60, 0.25, false);
    const left = before.world.children[0];
    const right = after.world.children[0];
    expect(right.quaternion.toArray()).toEqual(left.quaternion.toArray());
    expect(right.position.toArray()).toEqual(left.position.toArray());
    expect(right.getObjectByName("eye")!.scale.toArray()).toEqual(left.getObjectByName("eye")!.scale.toArray());
  }
  before.dispose();
  after.dispose();
});
