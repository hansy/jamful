import { normalize, options, adjustable, choiceKey, slots } from "../src/catalog";
import { rig } from "../src/motion";

// Case zero approximates the purple pilot in the supplied reference.
export function fitCase(id: number) {
  if (!id)
    return normalize({
      body: 1,
      color: 0,
      head: 4,
      headColor: 0,
      hair: 9,
      hairColor: 13,
      beard: 4,
      beardColor: 13,
      mustache: 2,
      mustacheColor: 2,
      feet: 2,
      feetColor: 4,
      gloves: 4,
      glovesColor: 10,
      hand: 37,
      handColor: 3,
      seed: 173,
    });
  let seed = id;
  function pick(count: number) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return Math.floor((seed * count) / 4294967296);
  }
  const a = normalize({
    seed: id,
    color: pick(16),
    height: pick(3) * 50,
    width: pick(3) * 50,
    taper: pick(3) * 50,
    eyeSize: pick(3) * 150 - 100,
    spacing: [200, 50, -100][id % 3],
    palmSize: (Math.floor(id / 2) % 3) * 50,
    footSize: (Math.floor(id / 7) % 3) * 50,
    thickness: (Math.floor(id / 11) % 3) * 50,
    legLength: pick(3) * 50,
    armLength: pick(3) * 50,
    hatTilt: pick(3) * 50,
    bounce: 100,
    energy: 100,
  });
  for (const slot of slots) a[slot] = pick(options[slot].length);
  a.body = id % options.body.length;
  a.head = id % options.head.length;
  a.move = id % options.move.length;
  a.idle = id % options.idle.length;
  for (const slot of adjustable) {
    a[choiceKey(a, slot, 0)] = pick(3);
    a[choiceKey(a, slot, 1)] = pick(3);
  }
  return a;
}
export function sweepPose(actor: ReturnType<typeof rig>, frame: number) {
  if (!frame) actor.react("spin");
  actor.update(1 / 15, (frame * Math.PI) / 8, false);
}
