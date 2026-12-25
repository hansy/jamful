import { expect, test } from "bun:test";
import { Mesh } from "three";
import {
  details,
  choiceKey,
  slots,
  options,
  normalize,
  adjustable,
  isEmpty,
  outfits,
  type Avatar,
} from "./src/catalog";
import { rig } from "./src/motion";
import { combine, genreNames, shuffle } from "./src/collection";

// Sample the mesh itself because different facial hair curves share topology.
function appearance(a: Partial<Avatar>, color = false, low = true) {
  const m = rig(normalize({ head: 0, hand: 0, wear: 0, ...a }), low);
  m.update(0.03, 0, false);
  m.world.updateMatrixWorld(true);
  const parts: string[] = [];
  m.world.traverseVisible((o) => {
    if (!(o instanceof Mesh)) return;
    const positions = o.geometry.attributes.position;
    const values = o.matrixWorld.elements.slice() as number[];
    for (let i = 0; i < positions.count; i += Math.ceil(positions.count / 16))
      values.push(positions.getX(i), positions.getY(i), positions.getZ(i));
    parts.push(values.map((x) => x.toFixed(4)).join(",") + (color ? o.material.color.getHexString() : ""));
  });
  m.dispose();
  return parts.join("|");
}
test("squad styles are distinct and equipped colors remain customizable", () => {
  for (const k of slots) {
    if (k === "move" || k === "idle") continue;
    const seen = new Map<string, string>();
    for (const [i, label] of options[k].entries()) {
      const v = { [k]: i };
      const shape = appearance(v);
      expect(seen.get(shape), k + " " + label).toBeUndefined();
      seen.set(shape, label);
      if (!isEmpty(k, i) && adjustable.includes(k)) {
        expect(
          appearance({ ...v, [k + "Color"]: 7 }, true) !== appearance({ ...v, [k + "Color"]: 8 }, true),
          k + " color " + label,
        ).toBe(true);
      }
    }
  }
});
test("genre rolls and preset changes preserve layered locked features and adjustments", () => {
  const a = normalize({
    ...outfits.Rancher,
    beard: 2,
    fullness: 91,
    curl: 25,
    hatTilt: 1,
    headSize: 75,
    hand: 1,
    offhand: 4,
  });
  const locks = ["hair", "head", "beard", "mustache", "hand", "offhand"] as const;
  for (const genre of genreNames) {
    const b = shuffle(a, genre, [...locks]);
    expect(normalize(b)).toEqual(b);
    for (const result of [b, combine(a, outfits.Wizard, [...locks])]) {
      for (const key of [...locks, "fullness", "curl", "hatTilt", "headSize"] as const)
        expect(result[key]).toBe(a[key]);
    }
  }
});
test("each item has two independent, effective controls in both models", () => {
  const failures: string[] = [];
  for (const k of adjustable)
    for (const [i, name] of options[k].entries()) {
      if (isEmpty(k, i)) continue;
      const a = normalize({ [k]: i, offhand: k === "offhand" ? i : 0 });
      const controls = details(a, k);
      if (controls?.length !== 2) {
        failures.push(k + " " + name);
        continue;
      }
      for (const low of [true, false]) {
        const shapes = new Set<string>();
        for (let u = 0; u < 3; u++)
          for (let v = 0; v < 3; v++) {
            const edited = appearance({ ...a, [choiceKey(a, k, 0)]: u, [choiceKey(a, k, 1)]: v }, false, low);
            if (shapes.has(edited)) failures.push([k, name, u, v, low].join(" "));
            shapes.add(edited);
          }
      }
    }
  expect(failures).toEqual([]);
}, 60000);
test("item traits survive swapping, saving and locked presets without transferring to another item", () => {
  const a = normalize({
    head: 1,
    hand: 2,
    offhand: 2,
    choice_head_1_0: 2,
    choice_head_9_0: 1,
    choice_hand_2_1: 1,
    choice_offhand_2_1: 2,
  });
  const b = normalize(JSON.parse(JSON.stringify({ ...a, head: 9 })));
  expect(b[choiceKey(b, "head", 0)]).toBe(1);
  const c = combine(b, outfits.Wizard, ["hand", "head"]);
  expect(c[choiceKey(a, "head", 0)]).toBe(2);
  expect(c[choiceKey(a, "hand", 1)]).toBe(1);
  expect(b[choiceKey(b, "offhand", 1)]).toBe(2);
  expect(normalize({ choice_head_1_1: 167 }).choice_head_1_1).toBe(2);
});
