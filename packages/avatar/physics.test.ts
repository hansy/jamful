import { expect, test } from "bun:test";
import { Box3, Matrix4, BoxGeometry, Group, Mesh, Vector3 } from "three";
import { flex, secondary } from "./src/physics";
import { rig } from "./src/motion";
import { normalize, options, choiceKey } from "./src/catalog";

test("bending keeps the root fixed, follows through, settles, and leaves shared meshes untouched", () => {
  for (const low of [true, false]) {
    const source = new BoxGeometry(0.3, 1, 0.2, 2, 12, 2);
    const rest = source.attributes.position.array.slice();
    const world = new Group();
    const lock = new Mesh(source);
    world.add(lock);
    flex(lock, { mode: "bend", pivot: [0, 0.5, 0], length: -1, strength: 0.4, rate: 10 });
    const sim = secondary(world, low);
    const step = (spin: number, n: number) => {
      for (let i = 0; i < n; i++) sim.update(1 / 60, spin, 0, true);
      const points = lock.geometry.attributes.position;
      let distance = 0;
      for (let j = 0; j < points.count; j++) {
        const d = Math.abs(points.getX(j) - rest[3 * j]);
        if (rest[3 * j + 1] === 0.5) expect(d).toBe(0);
        distance = Math.max(d, distance);
      }
      return distance;
    };
    expect(step(6, 14)).toBeGreaterThan(0.1);
    expect(step(0, 2)).toBeGreaterThan(0.05);
    expect(step(0, 180)).toBeLessThan(0.004);
    expect(source.attributes.position.array).toEqual(rest);
    step(-6, 12);
    sim.update(0.03, 0, 0, false);
    expect(lock.geometry.attributes.position.array).toEqual(rest);
    sim.dispose();
    expect(lock.geometry).toBe(source);
    source.dispose();
  }
});

test("liquids right themselves and moving pivots stay attached at uneven frame rates", () => {
  const world = new Group(),
    handle = new Group(),
    cup = new Group();
  world.add(handle);
  handle.add(cup);
  const anchor = new Vector3(0.2, 0.3, 0);
  flex(cup, { mode: "level", pivot: [0.2, 0.3, 0], strength: 0.25, rate: 10 });
  const sim = secondary(world, false);
  handle.rotation.z = 0.15;
  for (let i = 0; i < 100; i++) {
    sim.update([0.008, 0.033, 0.1][i % 3], 0, 0, true);
    expect(anchor.clone().applyQuaternion(cup.quaternion).add(cup.position).distanceTo(anchor)).toBeLessThan(
      0.00001,
    );
  }
  expect(Math.abs(cup.rotation.z + 0.15)).toBeLessThan(0.004);
  sim.dispose();
});

test("turning deforms the hat and facial hair, then reduced motion restores their geometry", () => {
  const actor = rig(normalize({ head: 1, beard: 5, move: 0, hair: 6, wear: 1, seed: 17 }));
  function snapshot(name: string) {
    const coords: number[] = [];
    actor.world.getObjectByName(name)!.traverse((o) => {
      if (o instanceof Mesh) for (const value of o.geometry.attributes.position.array) coords.push(value);
    });
    return coords;
  }
  for (const name of ["head", "hair", "beard", "scarfEnds"]) {
    actor.update(1 / 60, 0, true);
    const start = snapshot(name);
    for (let i = 0; i < 20; i++) actor.update(1 / 60, i * 0.09, false);
    expect(
      snapshot(name).some((v, i) => Math.abs(v - start[i]) > 0.0001),
      name,
    ).toBe(true);
    actor.update(1 / 60, 0, true);
    expect(snapshot(name)).toEqual(start);
  }
  actor.dispose();
});

// Measure every descendant because a swinging part often sits below a joint.
// Project directly into torso space so the camera angle cannot hide an overlap.
test("every handheld variant keeps both grips through an abrupt turn", () => {
  const relative = new Matrix4(),
    part = new Box3(),
    local = new Box3();
  for (let i = 1; i < options.hand.length; i++)
    for (let u = 0; u < 3; u++)
      for (let v = 0; v < 3; v++) {
        const avatar = normalize({
          seed: i * 100 + u * 3 + v,
          body: 5,
          head: 0,
          shirt: 0,
          shoulders: 0,
          move: (i + u + v) % options.move.length,
          idle: 0,
          armLength: 0,
          hand: i,
          offhand: i,
        });
        const slots = ["hand", "offhand"] as const;
        for (const key of slots) {
          avatar[choiceKey(avatar, key, 0)] = u;
          avatar[choiceKey(avatar, key, 1)] = v;
        }
        const actor = rig(avatar, true);
        actor.react("spin");
        const root = actor.world.children[0];
        const grips = slots.map((key) => {
          const item = root.getObjectByName(key)!;
          return { key, item, glove: item.parent!.getObjectByName("gloveMount")! };
        });
        for (let frame = 0; frame < 28; frame++) {
          actor.update(0.034, Math.sin(frame * 0.28) * 2, false);
          actor.world.updateMatrixWorld(true);
          const inverse = root.matrixWorld.clone().invert();
          for (const { key, item, glove } of grips) {
            const label = [options.hand[i], key, u, v, frame].join(" ");
            expect(local.setFromObject(item).intersectsBox(part.setFromObject(glove)), label).toBe(true);
            local.makeEmpty();
            item.traverse((node) => {
              if (!(node instanceof Mesh)) return;
              if (!node.geometry.boundingBox) node.geometry.computeBoundingBox();
              relative.multiplyMatrices(inverse, node.matrixWorld);
              local.union(part.copy(node.geometry.boundingBox!).applyMatrix4(relative));
            });
            const inside = key === "hand" ? -local.max.x : local.min.x;
            expect(Number.isFinite(inside) && inside > 0.695, label).toBe(true);
          }
        }
        actor.dispose();
      }
}, 30000);
