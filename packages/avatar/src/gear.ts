import { tools, ink, cream, gold, silver, wood, leaf, type Kit } from "./kit";
import { options, tint, size } from "./catalog";
import { variant } from "./variants";
import * as T from "three";
import { TessellateModifier } from "three/examples/jsm/modifiers/TessellateModifier.js";
import { flex } from "./physics";

type Point = [number, number];
type Finish = "metal" | "wood" | "cloth" | "ceramic" | "leather" | "glass" | "clearGlass";
const brass = "#e59537",
  steel = "#747593",
  mint = "#58f4df",
  red = "#e74537",
  sun = "#ffdc6a",
  white = "#fffdf3",
  bark = "#592739";
const sides = [-1, 1];
const tau = Math.PI * 2;
const polar = (r: number, t: number): Point => [Math.sin(t) * r, Math.cos(t) * r];
function mark<M extends T.Mesh>(o: M, surface: Finish) {
  o.userData.surface = surface;
  return o;
}
export function handKit(k: Kit, parent: T.Group, s: number) {
  const kit = tools(k);
  const { a, group, part, shape, tube, rod, box, ball, gem } = kit;
  const slot = s < 0 ? "hand" : "offhand",
    c = tint(a, slot),
    name = options[slot][a[slot]],
    u = variant(a, slot, 0),
    v = variant(a, slot, 1);
  const g = group(parent, s * 0.545, -0.14, 0.063, size(a, slot));
  g.name = slot;
  // Choose a finish for the shell. Handles and inlays opt into a different
  // finish below as they are turned or stamped.
  g.userData.surface = ["Bow", "Lasso", "Fishing rod", "Guitar", "Drumstick", "Cane", "Paintbrush"].includes(name)
    ? "wood"
    : ["Spellbook", "Map", "Flag", "Kite", "Umbrella"].includes(name)
      ? "cloth"
      : ["Balloon", "Potion", "Crystal ball", "Hourglass", "Beacon"].includes(name)
        ? "glass"
        : ["Coffee", "Skull", "Pizza", "Lollipop", "Sunflower", "Controller"].includes(name)
          ? "ceramic"
          : "metal";
  g.scale.x *= -s;
  // Reserve space at the shoulder for the full excursion, including when
  // the hand is mirrored. The pivot stays inside the palm in both hands.
  const weight = ["Pickaxe", "Hammer", "Axe", "Shovel", "Wrench", "Trophy", "Frying pan"].includes(name);
  const buoyant = name === "Balloon" || name === "Kite";
  g.userData.sweep =
    buoyant || name === "Lantern" || name === "Map"
      ? 0.16
      : weight || name === "Sunflower" || name === "Fishing rod"
        ? 0.105
        : 0.062;
  // Rigid pieces rotate at the wrist, loose parts get separate anchors.
  if (
    weight ||
    [
      "Shield",
      "Sword",
      "Dagger",
      "Saber",
      "Trident",
      "Blaster",
      "Hook",
      "Cane",
      "Boomerang",
      "Key",
      "Tennis racket",
      "Magnifier",
      "Skateboard",
      "Snowboard",
      "Controller",
      "Microphone",
      "Flashlight",
      "Beacon",
      "Skull",
      "Lollipop",
      "Drumstick",
    ].includes(name)
  ) {
    flex(g, {
      mode: "swing",
      pivot: [0, 0, 0],
      axis: "y",
      length: 1,
      rate: weight ? 9 : 16,
      strength: weight ? 0.088 : 0.043,
    });
  }

  // Caches contain only fixed profiles and the three authored variations per choice.
  function plate(
    color: string,
    points: Point[],
    depth: number,
    x = 0,
    y = 0,
    z = 0,
    r = 0.008,
    surface: Finish = "metal",
  ) {
    const geo = shape("forged" + JSON.stringify([name, surface, points, depth, r]), () => {
      const path = new T.Shape(points.map(([i, j]) => new T.Vector2(i, j)));
      const solid = new T.ExtrudeGeometry(path, {
        depth,
        bevelSize: r,
        bevelThickness: r,
        bevelSegments: k.low ? 1 : 2,
      }).translate(0, 0, -depth / 2);
      // A single triangle spanning a flexible panel would cut through its
      // embroidery or printed details as soon as the surface curves.
      return (surface === "cloth" && (name === "Flag" || name === "Map")) || name === "Pizza"
        ? new TessellateModifier(k.low ? 0.17 : 0.095, 10).modify(solid)
        : solid;
    });
    return mark(part(geo, color, x, y, z, 1, 1, 1), surface);
  }
  function profile(
    color: string,
    points: Point[],
    x = 0,
    y = 0,
    z = 0,
    surface: Finish = "metal",
    segments = k.low ? 12 : 28,
  ) {
    const geo = shape(
      "turned" + JSON.stringify([points, segments]),
      () =>
        new T.LatheGeometry(
          points.map(([i, j]) => new T.Vector2(i, j)),
          segments,
        ),
    );
    return mark(part(geo, color, x, y, z, 1, 1, 1), surface);
  }
  function disk(color: string, x: number, y: number, z: number, r: number, d = 0.04) {
    return rod(color, x, y, z, r, d).rotateX(Math.PI / 2);
  }
  function curve(color: string, points: Point[], radius: number, x = 0, y = 0, z = 0, end = radius) {
    return tube(
      points.map(([px, py], i) => [px, py, 0, i === points.length - 1 ? end : radius]),
      color,
      x,
      y,
      z,
    );
  }
  function wrap(color: string, x: number, y: number, r: number, length: number, turns = 4) {
    const points = Array.from(
      { length: turns * 10 + 1 },
      (_, i) =>
        new T.Vector3(r * Math.sin((i * tau) / 10), (length * i) / (turns * 10), r * Math.cos((i * tau) / 10)),
    );
    const geo = shape(
      "wrapped" + [r, length, turns],
      () => new T.TubeGeometry(new T.CatmullRomCurve3(points), turns * (k.low ? 6 : 14), 0.013, 6, false),
    );
    return mark(part(geo, color, x, y, 0, 1, 1, 1), "leather");
  }
  function grip(top: number, style = 0, color = wood, bottom = -0.284) {
    const base = style === 0 ? color : style === 1 ? bark : ink;
    mark(
      rod(base, 0, (top + bottom) / 2, 0, 0.055, top - bottom, 1.12),
      style === 0 ? "wood" : style === 1 ? "leather" : "metal",
    );
    rod(style === 2 ? silver : brass, 0, bottom, 0, 0.076, 0.072, 0.9);
    if (style === 1) wrap(wood, 0, 0.14, 0.058, Math.max(0.09, top - 0.176));
    if (style === 2) for (let i = 0; i < 3; i++) rod(i === 1 ? mint : silver, 0, top - 0.048 * i, 0, 0.072, 0.028);
    else rod(gold, 0, top - 0.026, 0, 0.071, 0.06);
  }
  function bolt(color: string, x: number, y: number, z: number, r: number) {
    return plate(
      color,
      [
        [0.14, 1],
        [-0.84, -0.1],
        [-0.23, -0.1],
        [-0.46, -1],
        [0.85, 0.21],
        [0.22, 0.21],
        [0.67, 1],
      ],
      0.15,
      x,
      y,
      z,
      0.02,
    ).scale.setScalar(r);
  }
  function bow(color: string, x: number, y: number, z: number, r: number) {
    for (const d of sides) {
      plate(
        color,
        [
          [0, 0],
          [0.68, 0.46],
          [1, 0.42],
          [1, -0.44],
          [0.62, -0.38],
        ],
        0.29,
        x,
        y,
        z,
        0.06,
        "cloth",
      ).scale.set(d * r, r, r);
      plate(
        color,
        [
          [0, 0],
          [0.33, 0],
          [0.77, -0.83],
          [0.42, -0.72],
          [0.26, -1],
        ],
        0.11,
        x,
        y,
        z - 0.012,
        0.022,
        "cloth",
      ).scale.set(d * r, r, r);
    }
    ball(gold, x, y, z + 0.017, r * 0.29, r * 0.32, r * 0.26);
  }
  function skull(color: string, x: number, y: number, z: number, r: number) {
    const points: Point[] = [
      [-0.47, -0.98],
      [-0.5, -0.52],
      [-0.92, -0.26],
      [-1, 0.28],
      [-0.75, 0.74],
      [-0.33, 0.96],
      [0.33, 0.96],
      [0.75, 0.74],
      [1, 0.28],
      [0.92, -0.26],
      [0.5, -0.52],
      [0.47, -0.98],
    ];
    plate(color, points, 0.31, x, y, z, 0.04, "ceramic").scale.setScalar(r);
    for (const d of sides)
      ball(ink, x + d * 0.39 * r, y + 0.01 * r, z + 0.21 * r, 0.27 * r, 0.34 * r, 0.05 * r).rotateZ(-d * 0.23);
    gem(ink, x, y - 0.37 * r, z + 0.21 * r, 0.105 * r, 0.145 * r, 0.038 * r);
    for (const d of sides) box(ink, x + d * 0.16 * r, y - 0.85 * r, z + 0.21 * r, 0.073 * r, 0.29 * r, 0.045 * r);
  }
  function flame(color: string, x: number, y: number, z: number, r: number) {
    const points: Point[] = [
      [-0.7, 0.27],
      [-0.97, 0.85],
      [-0.81, 1.55],
      [-0.45, 1.18],
      [-0.2, 1.4],
      [0.13, 2.85],
      [0.63, 1.99],
      [0.65, 1.37],
      [0.92, 1.66],
      [0.97, 0.66],
      [0.47, 0.09],
      [0, 0],
    ];
    plate(color, points, 0.41, x, y, z, 0.078, "glass").scale.setScalar(r);
    gem(sun, x, y + 0.75 * r, z + 0.27 * r, 0.42 * r, 0.74 * r, 0.16 * r);
  }
  return { ...kit, g, name, c, u, v, plate, profile, disk, curve, wrap, grip, bolt, bow, skull, flame };
}
export type Hand = ReturnType<typeof handKit>;

function weapon(h: Hand) {
  const {
    name,
    g,
    c,
    u,
    v,
    plate,
    profile,
    disk,
    curve,
    grip,
    bolt,
    skull,
    ball,
    ring,
    star,
    gem,
    rod,
    hoop,
    box,
    tube,
  } = h;
  switch (name) {
    case "Staff": {
      const pole = [wood, brass, ink][u];
      if (!u) {
        mark(
          tube(
            [
              [-0.04, -1.09, 0, 0.027],
              [0, -0.73, 0, 0.05],
              [0, 0, 0, 0.062],
              [-0.07, 0.44, 0.036, 0.052],
              [0.02, 0.74, 0, 0.09],
              [0, 0.93, 0, 0.061],
            ],
            pole,
          ),
          "wood",
        );
        curve(
          bark,
          [
            [0, 0.19],
            [-0.1, 0.44],
            [0.02, 0.66],
            [0.065, 0.8],
          ],
          0.021,
          0,
          0,
          0.048,
          0.004,
        );
      } else {
        grip(0.88, u, pole, -1.03);
        if (u === 1)
          profile(brass, [
            [0, 0.64],
            [0.142, 0.71],
            [0.091, 0.78],
            [0.172, 0.86],
            [0.18, 0.93],
            [0, 0.93],
          ]);
        else for (const d of sides) box(mint, d * 0.044, 0.51, 0.04, 0.019, 0.461, 0.029);
      }
      for (const d of sides) {
        const col = u === 2 ? silver : pole;
        if (!u)
          tube(
            [
              [0, 0.72, 0, 0.076],
              [d * 0.17, 0.9, 0, 0.059],
              [d * 0.23, 1.08, 0, 0.039],
              [d * 0.256, 1.26, 0, 0.004],
            ],
            col,
          );
        else
          plate(
            col,
            [
              [0, 0.76],
              [0.299, 0.98],
              [0.25, 1.28],
              [0.16, 0.97],
              [0, 0.91],
            ],
            0.09,
          ).scale.x = d;
      }
      rod(gold, 0, 0.77, 0, 0.117, 0.046);
      const focus = h.group(g);
      flex(focus, {
        mode: "swing",
        pivot: [0, 0.91, 0],
        axis: "y",
        length: 0.45,
        rate: 7,
        strength: 0.085,
        wind: 0.35,
      });
      if (v === 0) {
        profile(
          c,
          [
            [0, 0.848],
            [0.169, 1.026],
            [0.124, 1.216],
            [0, 1.39],
          ],
          0,
          0,
          0,
          "glass",
          6,
        );
        gem(white, -0.054, 1.128, 0.124, 0.033, 0.095, 0.018);
      } else if (v === 1) {
        mark(ball(c, 0, 1.067, 0, 0.203, 0.203, 0.203), "glass");
        ring(gold, 0, 1.082, 0, 0.266, 0.266, 0.105).rotateY(0.33);
        ball(white, -0.074, 1.15, 0.162, 0.038, 0.034, 0.021);
      } else {
        star(gold, 0, 1.12, 0, 0.298, 9);
        disk(c, 0, 1.12, 0.042, 0.149, 0.089);
        star(cream, 0, 1.12, 0.094, 0.082, 4);
      }
      break;
    }
    case "Dagger":
    case "Sword": {
      grip(0.28, 1);
      gem(gold, 0, -0.302, 0, 0.094, 0.11, 0.094);
      const knot = h.group(g);
      flex(knot, {
        mode: "bend",
        pivot: [0, -0.344, 0],
        axis: "y",
        length: -0.29,
        strength: 0.4,
        rate: 10,
        wind: 0.24,
      });
      for (const d of sides) {
        mark(
          curve(
            c,
            [
              [0, -0.34],
              [d * 0.036, -0.47],
              [d * 0.05 - 0.07, -0.63 + d * 0.04],
            ],
            0.029,
            0,
            0,
            0,
            0.012,
          ),
          "cloth",
        );
      }
      h.attach(g);
      const short = name === "Dagger",
        len = short ? 0.68 : 1;
      // Rows are side boundaries. A central keel and two beveled edges run through every profile.
      const rows = [
        [
          [0, 0.091],
          [0.13, 0.14],
          [0.22, 0.107],
          [0.77, 0.113],
          [1, 0.001],
        ],
        [
          [0, 0.083],
          [0.28, 0.107],
          [0.65, 0.167],
          [0.81, 0.14],
          [0.95, 0.076],
          [1, 0.001],
        ],
        [
          [0, 0.115],
          [0.18, 0.144],
          [0.28, 0.079],
          [0.31, 0.147],
          [0.44, 0.083],
          [0.49, 0.143],
          [0.6, 0.08],
          [0.66, 0.131],
          [0.76, 0.08],
          [1, 0.001],
        ],
      ][u];
      const sections = rows.map(([t, r]) => ({
        y: 0.255 + t * len,
        x: u === 1 ? -0.298 * t * t * t : short && u === 2 ? 0.067 * Math.sin(10 * t) : 0,
        r,
      }));
      // Six tapered longitudinal facets meet at the tip. Sharing the same
      // outline on the polished edge and the colored steel eliminates decals
      // fighting at shallow camera angles.
      const rows3D = sections.map(({ x, y, r }) => {
        const depth = Math.min(0.054, r * 0.51);
        return [
          [x - r, y, 0],
          [x - r * 0.66, y, depth * 0.58],
          [x, y, depth],
          [x + r * 0.66, y, depth * 0.58],
          [x + r, y, 0],
          [x, y, -depth],
        ];
      });
      for (const edge of [true, false]) {
        const geo = h.shape("blade-" + name + u + edge, () => {
          const positions: number[] = [];
          for (let i = 1; i < rows3D.length; i++) {
            const a = rows3D[i - 1],
              b = rows3D[i];
            for (const j of edge ? [0, 3] : [1, 2, 4, 5]) {
              const next = (j + 1) % 6;
              positions.push(...a[j], ...a[next], ...b[next], ...a[j], ...b[next], ...b[j]);
            }
          }
          const result = new T.BufferGeometry();
          result.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
          result.computeVertexNormals();
          return result;
        });
        mark(h.part(geo, edge ? silver : c, 0, 0, 0, 1, 1, 1), "metal");
      }
      if (!h.low && u === 0)
        for (let i = 0; i < 3; i++) gem(gold, 0, 0.405 + i * 0.059, 0.054, 0.015, 0.022, 0.008);
      if (v === 0)
        for (const d of sides) {
          plate(
            brass,
            [
              [0, 0.177],
              [0.232, 0.199],
              [0.328, 0.351],
              [0.163, 0.291],
              [0.241, 0.37],
              [0.071, 0.319],
              [0, 0.283],
            ],
            0.116,
          ).scale.x = d;
          gem(gold, d * 0.13, 0.257, 0.073, 0.103, 0.026, 0.017).rotateZ(0.32 * d);
        }
      else if (v === 1) {
        rod(gold, 0, 0.242, 0, 0.07, 0.531).rotateZ(Math.PI / 2);
        if (short) hoop(gold, -0.23, 0.183, 0, 0.116);
        else
          curve(
            gold,
            [
              [-0.227, 0.246],
              [-0.306, 0.115],
              [-0.293, -0.164],
              [-0.192, -0.26],
              [0, -0.276],
            ],
            0.039,
          );
      } else {
        box(short ? cream : gold, 0, 0.241, 0, 0.594, 0.094, 0.157);
        for (const d of sides) gem(short ? white : brass, d * 0.265, 0.24, 0, 0.089, 0.082, 0.096);
      }
      gem(gold, 0, 0.257, 0.072, 0.122, 0.129, 0.052);
      gem(c, 0, 0.257, 0.116, 0.071, 0.082, 0.026);
      break;
    }
    case "Shield": {
      g.position.z = 0.332 + (h.a.gloves === 1 ? 0.07 : 0);
      const outline: Point[] =
        u === 0
          ? [
              [0, 0.502],
              [0.419, 0.347],
              [0.369, -0.132],
              [0.264, -0.324],
              [0, -0.531],
              [-0.264, -0.324],
              [-0.369, -0.132],
              [-0.419, 0.347],
            ]
          : u === 1
            ? Array.from({ length: 26 }, (_, i) => polar(0.484, (tau * i) / 26))
            : [
                [-0.355, 0.508],
                [0, 0.593],
                [0.355, 0.508],
                [0.355, -0.458],
                [0.249, -0.587],
                [-0.249, -0.587],
                [-0.355, -0.458],
              ];
      plate(brass, outline, 0.117, 0, 0, 0, 0.019);
      plate(c, outline, 0.063, 0, 0, 0.072, 0.009).scale.set(0.885, 0.888, 1);
      for (let i = 0; i < outline.length; i += u === 1 ? 3 : 1) {
        const [x, y] = outline[i];
        ball(cream, x * 0.953, y * 0.953, 0.073, 0.024, 0.024, 0.023);
      }
      if (!v) {
        star(gold, 0, 0.019, 0.11, 0.303, 9);
        ball(brass, 0, 0.019, 0.155, 0.142, 0.142, 0.061);
        star(cream, 0, 0.019, 0.218, 0.102, 4);
      }
      if (v === 1) {
        for (const d of sides)
          plate(
            cream,
            [
              [0, 0.119],
              [0.302, 0.221],
              [0.252, 0.099],
              [0.187, 0.089],
              [0.238, 0.026],
              [0.105, -0.013],
              [0.151, -0.094],
              [0, -0.144],
            ],
            0.03,
            0,
            0,
            0.13,
          ).scale.x = d;
        gem(gold, 0, 0, 0.16, 0.081, 0.287, 0.031);
      }
      if (v === 2) skull(cream, 0, 0, 0.137, 0.219);
      for (const d of sides)
        curve(
          bark,
          [
            [0, -0.197],
            [-0.096, 0],
            [0, 0.197],
          ],
          0.03,
          d * 0.091,
          0,
          -0.062,
        ).rotateY(1.571);
      break;
    }
    case "Bow": {
      const points: Point[] =
        u === 1
          ? [
              [0.29, -0.689],
              [0.092, -0.392],
              [0, 0],
              [0.092, 0.392],
              [0.29, 0.689],
            ]
          : u === 2
            ? [
                [0.236, -0.589],
                [0.095, -0.506],
                [0, -0.13],
                [0, 0.13],
                [0.095, 0.506],
                [0.236, 0.589],
              ]
            : [
                [0.29, -0.702],
                [0.113, -0.595],
                [-0.058, -0.4],
                [0, 0],
                [-0.058, 0.4],
                [0.113, 0.595],
                [0.29, 0.702],
              ];
      curve(c, points, 0.045);
      // Both tips stay pinned. A small rotation around their common chord
      // displaces only the nock, leaving the bow itself rigid.
      const string = h.group(g);
      flex(string, {
        mode: "swing",
        pivot: [points[0][0], 0, 0],
        axis: "x",
        length: 0.08,
        rotation: "y",
        strength: 0.32,
        rate: 25,
      });
      h.attach(g);
      for (const d of sides) {
        if (u === 2) hoop(ink, 0.236, d * 0.59, 0, 0.098);
        string.add(curve(bark, [points[d < 0 ? 0 : points.length - 1], [0.321, 0]], 0.012));
        rod(brass, [-0.041, 0.027, 0][u], d * 0.189, 0, 0.068, 0.061);
      }
      rod(wood, -0.087, 0, 0.061, 0.022, 0.862).rotateZ(1.571);
      disk(bark, 0.321, 0, 0.029, 0.026, 0.097);
      if (v === 0) gem(silver, -0.511, 0, 0.061, 0.139, 0.082, 0.029);
      if (v === 1)
        plate(
          red,
          [
            [-0.739, 0],
            [-0.452, 0.102],
            [-0.511, 0.042],
            [-0.379, 0],
            [-0.519, -0.022],
            [-0.419, -0.108],
          ],
          0.052,
          0,
          0,
          0.067,
        );
      if (v === 2)
        for (const d of sides) ball(red, -0.519, d * 0.046, 0.062, 0.116, 0.074, 0.044).rotateZ(0.425 * d);
      break;
    }
    case "Pickaxe":
    case "Axe":
    case "Hammer": {
      grip(0.871, name === "Pickaxe" ? v : 0);
      if (name === "Pickaxe") {
        for (const d of sides) {
          if (u === 0)
            curve(
              c,
              [
                [0, 0.8],
                [d * 0.244, 0.755],
                [d * 0.45, 0.564],
              ],
              0.078,
              0,
              0,
              0,
              0.005,
            );
          else if (u === 1) gem(c, d * 0.206, 0.738, 0, 0.267, 0.117, 0.098).rotateZ(-d * 0.287);
          else
            plate(
              c,
              [
                [0, 0.75],
                [0.392, 0.548],
                [0.281, 0.878],
                [0, 0.829],
              ],
              0.103,
            ).scale.x = d;
        }
        box(brass, 0, 0.787, 0, 0.182, 0.207, 0.18);
      } else if (name === "Hammer") {
        if (u === 2) rod(c, 0, 0.712, 0, 0.212, 0.721).rotateZ(1.571);
        else box(c, u === 1 ? -0.068 : 0, 0.72, 0, u === 1 ? 0.481 : 0.61, 0.284, 0.261);
        for (const d of sides) {
          if (u === 1 && d === 1)
            curve(
              c,
              [
                [0.11, 0.769],
                [0.271, 0.742],
                [0.389, 0.584],
              ],
              0.081,
              0,
              0,
              0,
              0.009,
            );
          else rod(silver, d * 0.304, 0.712, 0, 0.228, 0.109, 0.92).rotateZ(1.571);
        }
        const z = u === 2 ? 0.202 : 0.132;
        if (v === 0) bolt(cream, 0, 0.718, z, 0.133);
        if (v === 1) star(gold, 0, 0.718, z, 0.125);
        if (v === 2) gem(mint, 0, 0.718, z, 0.078, 0.117, 0.026);
      } else {
        for (const d of u === 1 ? sides : [-1]) {
          const p: Point[] =
            u === 2
              ? [
                  [0, 0.62],
                  [0.311, 0.553],
                  [0.396, 0.97],
                  [0, 0.898],
                ]
              : [
                  [0, 0.657],
                  [0.183, 0.622],
                  [0.288, 0.433],
                  [0.416, 0.705],
                  [0.353, 1.029],
                  [0.16, 0.867],
                  [0, 0.845],
                ];
          plate(c, p, 0.117).scale.x = d;
          curve(silver, u === 2 ? p.slice(1, 3) : p.slice(2, 5), 0.021, 0, 0, 0.056).scale.x = d;
        }
        box(brass, 0, 0.756, 0, 0.156, 0.257, 0.163);
        if (v === 0) for (const d of sides) ball(cream, 0, 0.75 + d * 0.071, 0.091, 0.031, 0.032, 0.017);
        if (v === 1) gem(mint, 0, 0.75, 0.106, 0.08, 0.114, 0.05);
        if (v === 2) skull(cream, 0, 0.75, 0.092, 0.107);
      }
      break;
    }
    case "Saber":
      grip(0.32, 2);
      if (v === 0) for (const d of sides) box(silver, d * 0.088, 0.308, 0, 0.053, 0.211, 0.09).rotateZ(-d * 0.287);
      if (v === 1) for (let i = 0; i < 3; i++) rod(silver, 0, 0.306 + i * 0.036, 0, 0.123, 0.019);
      if (v === 2) box(silver, 0, 0.281, 0, 0.527, 0.076, 0.12);
      if (u === 0) {
        rod(c, 0, 0.819, 0, 0.076, 1.039);
        rod(white, 0, 0.82, 0.061, 0.023, 0.986);
      }
      if (u === 1)
        plate(
          c,
          [
            [-0.049, 0.282],
            [-0.166, 0.834],
            [-0.023, 0.745],
            [-0.063, 1.354],
            [0.117, 0.612],
            [0.051, 0.679],
            [0.059, 0.282],
          ],
          0.073,
        );
      if (u === 2)
        for (const d of sides)
          curve(
            c,
            [
              [0, 0.28],
              [d * 0.094, 0.511],
              [d * 0.122, 1.287],
            ],
            0.049,
            0,
            0,
            0,
            0.021,
          );
      break;
    case "Trident":
      grip(0.799);
      for (const d of [-1, 0, 1]) {
        const x = d * 0.235;
        curve(
          c,
          [
            [0, 0.73],
            [x, 0.84],
            [x, 1.176],
          ],
          0.034,
        );
        if (u === 0) gem(c, x, 1.187, 0, 0.079, 0.169, 0.039);
        if (u === 1)
          curve(
            c,
            [
              [x, 1.159],
              [x - 0.047, 1.289],
              [x - 0.144, 1.222],
            ],
            0.038,
            0,
            0,
            0,
            0.004,
          );
        if (u === 2) bolt(c, x, 1.157, 0, 0.156);
      }
      if (v === 0) ball(cream, 0, 0.79, 0.018, 0.114, 0.114, 0.105);
      if (v === 1)
        for (let i = -2; i <= 2; i++) ball(sun, i * 0.047, 0.823, 0.048, 0.052, 0.139, 0.044).rotateZ(-i * 0.254);
      if (v === 2) star(gold, 0, 0.803, 0.061, 0.172);
      break;
    case "Blaster":
      grip(0.337, 2);
      box(c, -0.107, 0.361, 0, 0.591, 0.263, 0.255);
      for (const d of u === 1 ? sides : [0])
        rod(steel, -0.484, 0.36 + 0.081 * d, 0, [0.081, 0.061, 0.144][u], 0.31, u === 2 ? 0.67 : 1).rotateZ(1.571);
      if (!u)
        for (let i = 0; i < 3; i++)
          rod(mint, -0.444 - i * 0.075, 0.36, 0, 0.123 - i * 0.007, 0.037).rotateZ(1.571);
      if (v === 0) box(mint, -0.127, 0.521, 0, 0.099, 0.093, 0.086);
      if (v === 1) rod(ink, -0.073, 0.534, 0, 0.073, 0.337).rotateZ(1.571);
      if (v === 2) for (const d of sides) box(ink, -0.123 + 0.199 * d, 0.516, 0, 0.047, 0.086, 0.124);
      for (let i = 0; i < 3; i++) box(cream, -0.27 + i * 0.073, 0.358, 0.13, 0.033, 0.129, 0.028).rotateZ(-0.34);
      break;
    case "Hook":
      profile(v === 0 ? gold : c, [
        [0, 0.093],
        [0.119, 0.112],
        [0.158, 0.216],
        [0.167, 0.279],
        [0, 0.28],
      ]);
      for (const d of u === 1 ? sides : [-1])
        tube(
          [
            [0, 0.264, 0, 0.058],
            [d * 0.061, 0.51, 0, 0.064],
            [d * 0.258, 0.608, 0, 0.058],
            [d * 0.371, 0.443, 0, 0.009],
          ],
          c,
        );
      if (u === 2) gem(c, -0.349, 0.519, 0, 0.086, 0.029, 0.032).rotateZ(-0.62);
      if (v === 1)
        for (const d of [-1, 0, 1])
          ball(cream, d * 0.097, 0.221, 0.139 - 0.037 * Math.abs(d), 0.034, 0.034, 0.034);
      if (v === 2) ball(cream, 0, 0.206, 0.137, 0.091, 0.092, 0.06);
      break;
    default:
      return false;
  }
  return true;
}

export function held(k: Kit, parent: T.Group, s: number) {
  const h = handKit(k, parent, s);
  if (weapon(h)) return;
  const {
    name,
    g,
    c,
    u,
    v,
    plate,
    profile,
    disk,
    curve,
    wrap,
    grip,
    bolt,
    bow,
    skull,
    flame,
    ball,
    ring,
    star,
    gem,
    rod,
    hoop,
    box,
  } = h;
  switch (name) {
    case "Coffee": {
      const r = [0.201, 0.188, 0.138][u],
        y = [0.453, 0.521, 0.64][u];
      profile(
        c,
        [
          [0, 0.11],
          [r * 0.77, 0.11],
          [r * 0.84, 0.142],
          [r, y - 0.036],
          [r + 0.009, y],
          [r * 0.915, y + 0.026],
          [r * 0.853, y + 0.026],
          [r * 0.85, y - 0.055],
          [0, y - 0.055],
        ],
        0,
        0,
        0,
        "ceramic",
      );
      if (!u)
        curve(
          c,
          [
            [-0.171, 0.408],
            [-0.317, 0.392],
            [-0.33, 0.271],
            [-0.181, 0.221],
          ],
          0.041,
        );
      if (u === 1) {
        rod(wood, 0, 0.287, 0, 0.173, 0.167, 1.08);
        ring(cream, 0, y, 0, 0.19, 0.19, 0.18);
      }
      if (u === 2) {
        rod(silver, 0, y - 0.061, 0, r + 0.01, 0.071);
        ring(ink, 0, y - 0.123, 0, 0.153, 0.153, 0.121);
      }
      disk(cream, 0, 0.326, r * 0.946, 0.081, 0.023);
      ball(bark, 0, 0.329, r * 0.998, 0.034, 0.058, 0.016).rotateZ(0.59);
      const contents = h.group(g);
      flex(contents, {
        mode: "level",
        pivot: [0, y - 0.003, 0],
        axis: "y",
        length: 0.1,
        rate: v === 1 ? 13 : 9,
        strength: v === 1 ? 0.055 : 0.127,
      });
      rod(bark, 0, y - 0.032, 0, r * 0.846, 0.076);
      if (!v) {
        ring("#ba8244", 0, y + 0.006, 0, r * 0.623, r * 0.623, 0.041);
        for (const d of sides) ball(cream, d * r * 0.34, y + 0.006, r * 0.41, 0.017, 0.008, 0.017);
      }
      h.attach(g);
      if (!v) ring(cream, 0, y + 0.028, 0, r * 0.924, r * 0.924, 0.126);
      h.attach(contents);
      if (v === 1) {
        profile(
          white,
          [
            [0, 0],
            [r, 0.008],
            [r, 0.087],
            [r * 0.59, 0.094],
            [r * 0.74, 0.128],
            [r * 0.44, 0.165],
            [0, 0.241],
          ],
          0,
          y - 0.009,
          0,
          "ceramic",
        );
        ball(red, 0.04, y + 0.19, 0, 0.052, 0.054, 0.052);
      }
      if (v === 2) {
        rod(red, 0.073, y + 0.133, 0, 0.023, 0.313).rotateZ(-0.293);
        for (const d of sides)
          mark(box(mint, -0.036, y + 0.025, d * 0.052, 0.089, 0.076, 0.075).rotateY(d * 0.45), "glass");
      }
      break;
    }
    case "Beacon":
    case "Flashlight": {
      const light = name === "Flashlight";
      grip(0.375, 2);
      profile(c, [
        [0.057, 0.204],
        [0.124, 0.244],
        [0.117, 0.371],
        [0.161, 0.409],
        [0.182, 0.468],
        [0, 0.468],
      ]);
      const lens = light ? [white, sun, "#c185ff"][v] : mint;
      if (!u) mark(ball(lens, 0, 0.493, 0, 0.167, 0.154, 0.167), "glass");
      if (u === 1) {
        rod(lens, 0, 0.535, 0, 0.152, 0.167);
        rod(ink, 0, 0.624, 0, 0.176, 0.037);
      }
      if (u === 2) {
        rod(lens, 0, 0.597, 0, 0.132, 0.267);
        rod(c, 0, 0.766, 0, 0.219, 0.141, 0.128);
      }
      if (light) {
        if (v === 0) ring(cream, 0, 0.447, 0, 0.186, 0.186, 0.132);
        if (v === 1) star(sun, 0, 0.58, 0, 0.283, 8);
        if (v === 2) for (const d of sides) box(ink, d * 0.143, 0.492, 0.108, 0.056, 0.23, 0.055);
      } else if (v === 0) ring(brass, 0, 0.549, 0, 0.289, 0.289, 0.101).rotateY(0.274);
      else if (v === 1) bolt(gold, 0, 0.572, 0.178, 0.171);
      else for (const d of sides) box(red, d * 0.17, 0.569, 0, 0.062, 0.156, 0.053).rotateZ(-d * 0.743);
      break;
    }
    case "Spellbook":
    case "Map": {
      const map = name === "Map",
        y = 0.433;
      if (!map) {
        box(cream, 0, y, 0, 0.527, 0.639, 0.145);
        // Two loose leaves peek out at the fore-edge of the closed book.
        for (const d of sides) {
          const page = h.group(g);
          flex(page, {
            mode: "bend",
            pivot: [0.235, y, 0],
            axis: "x",
            length: 0.11,
            rate: 12 + 2 * d,
            wind: 0.68,
            strength: 0.24,
          });
          box(d < 0 ? "#e7c999" : cream, 0.27, y, d * 0.031, 0.136 + 0.021 * d, 0.586, 0.018).rotateZ(0.035 * d);
        }
        const ribbon = h.group(g);
        flex(ribbon, {
          mode: "bend",
          pivot: [0.147, 0.132, 0],
          axis: "y",
          length: -0.293,
          rate: 10,
          strength: 0.34,
          wind: 0.46,
        });
        plate(
          red,
          [
            [0.141, 0.16],
            [0.214, 0.16],
            [0.323, -0.168],
            [0.26, -0.115],
            [0.212, -0.163],
          ],
          0.017,
          0,
          0,
          0,
          0.003,
          "cloth",
        );
        h.attach(g);
        for (const d of sides) box(c, 0, y, d * 0.091, 0.574, 0.683, 0.046);
        rod(u === 0 ? gold : wood, -0.264, y, 0, 0.117, 0.684);
        for (const d of sides) {
          if (!u) box(gold, 0, y + d * 0.26, 0.107, 0.548, 0.04, 0.029);
          if (u === 1)
            curve(
              leaf,
              [
                [-0.202, 0],
                [-0.089, d * 0.24],
                [0.133, d * 0.255],
                [0.255, d * 0.154],
              ],
              0.023,
              0,
              y,
              0.131,
              0.004,
            );
          if (u === 2)
            for (let i = 0; i < 5; i++) hoop(silver, -0.16 + i * 0.098, y + d * 0.235, 0.121, 0.054, 0.046, 0.146);
        }
        if (v === 0) {
          disk(gold, 0, y, 0.139, 0.168);
          disk(c, 0.074, y + 0.041, 0.169, 0.129);
        }
        if (v === 1) {
          ball(cream, 0, y, 0.121, 0.207, 0.134, 0.04);
          gem(ink, 0, y, 0.166, 0.047, 0.131, 0.015);
        }
        if (v === 2) flame(red, 0, 0.286, 0.152, 0.111);
      } else {
        flex(g, {
          mode: "bend",
          pivot: [0, 0.15, 0],
          axis: "y",
          length: 0.58,
          strength: u === 0 ? 0.07 : 0.17,
          rate: 14,
          wind: 0.55,
        });
        plate(
          cream,
          [
            [-0.344, -0.272],
            [0.35, -0.266],
            [0.353, 0.298],
            [0.055, 0.264],
            [0, u === 2 ? 0.109 : 0.285],
            [-0.098, 0.293],
            [-0.351, 0.258],
          ],
          0.042,
          0,
          y,
          0,
          0.007,
          "cloth",
        );
        if (!u) for (const d of sides) rod(c, d * 0.343, y, 0, 0.061, 0.642);
        if (u === 1) for (const d of sides) box(wood, d * 0.146, y, 0.022, 0.017, 0.531, 0.014);
        if (!v) {
          for (const d of sides) box(c, 0.048, y, 0.04, 0.348, 0.048, 0.031).rotateZ(d * 0.763);
        }
        if (v === 1) for (const d of sides) gem(c, d * 0.107, y, 0.04, 0.134, 0.185, 0.019);
        if (v === 2)
          for (const d of [-1, 0, 1]) box(c, d * 0.11, y, 0.038, 0.096, 0.28 - 0.083 * Math.abs(d), 0.045);
      }
      break;
    }
    case "Watering can": {
      flex(g, { mode: "swing", pivot: [0, 0, 0], axis: "x", length: -0.84, strength: 0.122, rate: 8 });
      curve(
        c,
        [
          [0.049, -0.156],
          [0, 0.026],
          [-0.188, 0.08],
          [-0.214, -0.096],
        ],
        0.044,
      );
      if (u === 2) ball(c, -0.365, -0.172, 0, 0.283, 0.225, 0.214);
      else rod(c, -0.35, -0.171, 0, 0.254, 0.375, u === 1 ? 1.26 : 0.91);
      ring(gold, -0.35, 0.013, 0, [0.226, 0.322, 0.215][u], [0.226, 0.322, 0.215][u], 0.157);
      const water = h.group(g);
      flex(water, { mode: "level", pivot: [-0.35, 0.047, 0], axis: "y", length: 0.13, strength: 0.085, rate: 9 });
      const r = [0.208, 0.29, 0.16][u];
      mark(rod("#57bede", -0.35, u === 2 ? 0.025 : 0, 0, r, 0.044), "glass");
      h.attach(g);
      curve(
        c,
        [
          [-0.51, -0.235],
          [-0.697, -0.131],
          [-0.822, 0.148],
        ],
        0.062,
      );
      if (!v) rod(steel, -0.829, 0.14, 0, 0.116, 0.129, 0.487).rotateZ(-2.66);
      if (v === 1) rod(brass, -0.822, 0.143, 0, 0.077, 0.068).rotateZ(0.41);
      if (v === 2) star(sun, -0.822, 0.161, 0, 0.158, 7);
      break;
    }
    case "Lantern":
      flex(g, { mode: "swing", pivot: [0, 0, 0], axis: "y", length: -0.79, strength: 0.218, rate: 7 });
      hoop(ink, 0, -0.153, 0, 0.181);
      for (const d of sides) rod(c, 0, -0.521 + 0.216 * d, 0, 0.279, 0.099, !u ? 1 : u === 1 ? 0.89 : 0.126);
      if (u !== 2) for (const d of sides) rod(c, 0.204 * d, -0.534, 0, 0.026, 0.451);
      if (u === 1)
        for (let i = -2; i <= 2; i++)
          ring(c, 0, -0.518 + 0.076 * i, 0, 0.276 - 0.016 * i * i, 0.276 - 0.016 * i * i, 0.139);
      if (u === 2) for (const d of sides) box(ink, 0.173 * d, -0.539, 0, 0.049, 0.464, 0.053).rotateZ(-d * 0.144);
      if (!v) {
        rod(cream, 0, -0.607, 0, 0.081, 0.242);
        flame(red, 0, -0.513, 0, 0.076);
      }
      if (v === 1) gem(mint, 0, -0.509, 0, 0.123, 0.213, 0.13);
      if (v === 2) ball(sun, 0, -0.526, 0, 0.173, 0.18, 0.167);
      break;
    case "Fishing rod": {
      flex(g, { mode: "swing", pivot: [0, 0, 0], axis: "y", length: 1.2, strength: 0.048, rate: 14 });
      grip(0.735, u, u === 2 ? wood : c);
      disk(c, 0, 0.267, 0.062, 0.135);
      if (!u) for (let i = 0; i < 2; i++) rod(c, 0, 0.423 + i * 0.181, 0, 0.068, 0.041);
      const tip = h.group(g);
      flex(tip, { mode: "swing", pivot: [0, 0.71, 0], length: 0.45, rate: 15, strength: 0.127 });
      mark(rod([c, bark, ink][u], 0, 0.934, 0, 0.051, 0.474, 0.51), u === 2 ? "metal" : "wood");
      rod(gold, 0, 1.153, 0, 0.044, 0.048);
      if (u === 2)
        curve(
          leaf,
          [
            [0, 0.982],
            [0.165, 1.132],
            [0.215, 1.26],
          ],
          0.029,
        );
      const line = h.group(tip);
      flex(line, {
        mode: "swing",
        pivot: [0, 1.159, 0],
        axis: "y",
        length: -1,
        strength: [0.238, 0.176, 0.155][v],
        rate: [10, 8, 7][v],
        wind: 0.125,
      });
      curve(
        cream,
        [
          [0, 1.159],
          [-0.226, 1.004],
          [-0.453, 0.557],
        ],
        0.013,
      );
      if (v === 0) {
        ball(c, -0.452, 0.513, 0, 0.068, 0.14, 0.073);
        rod(cream, -0.452, 0.532, 0, 0.072, 0.041);
      }
      if (v === 1) {
        ball(c, -0.452, 0.391, 0, 0.128, 0.212, 0.074);
        gem(c, -0.452, 0.187, 0, 0.116, 0.114, 0.046);
        ball(ink, -0.498, 0.477, 0.061, 0.031, 0.031, 0.021);
      }
      if (v === 2) {
        box(wood, -0.45, 0.414, 0, 0.183, 0.321, 0.167);
        box(wood, -0.53, 0.29, 0, 0.353, 0.181, 0.178);
      }
      break;
    }
    case "Shovel":
      grip(0.757, v);
      if (u === 2)
        for (const d of [-1, 0, 1])
          curve(
            c,
            [
              [0, 0.61],
              [0.153 * d, 0.718],
              [0.172 * d, 1.013],
            ],
            0.033,
          );
      else
        plate(
          c,
          [
            [-0.207, 0.607],
            [0.207, 0.607],
            [0.201, 0.938],
            [0, u === 0 ? 1.099 : 0.938],
            [-0.201, 0.951],
          ],
          0.064,
        );
      if (v === 1) for (const d of sides) ball(brass, d * 0.072, 0.682, 0.043, 0.034, 0.035, 0.024);
      break;
    case "Torch":
      grip(0.526, u);
      rod(u === 0 ? steel : u === 1 ? bark : brass, 0, 0.563, 0, 0.116, 0.153, 1.536);
      if (u === 1) wrap(wood, 0, 0.45, 0.149, 0.174);
      if (u === 2) for (const d of [-1, 0, 1]) gem(gold, d * 0.112, 0.632, 0.094, 0.056, 0.126, 0.042);
      flex(h.group(g), {
        mode: "bend",
        pivot: [0, 0.613, 0],
        axis: "y",
        length: 0.5,
        strength: 0.29,
        rate: 17,
        wind: 0.96,
      });
      if (v === 0) flame(c, 0, 0.614, 0, 0.195);
      if (v === 1) mark(ball(c, 0, 0.799, 0, 0.193, 0.212, 0.187), "glass");
      if (v === 2)
        for (const d of [-1, 0, 1]) flame(c, d * 0.123, 0.607, 0.043 * Math.abs(d), 0.152 - 0.051 * Math.abs(d));
      break;
    case "Wrench":
      grip(0.58, v, c);
      if (!u)
        curve(
          c,
          [
            [-0.169, 0.831],
            [-0.144, 0.59],
            [0, 0.511],
            [0.144, 0.59],
            [0.169, 0.831],
          ],
          0.079,
        );
      if (u === 1) hoop(c, 0, 0.716, 0, 0.201, 0.201, 0.61);
      if (u === 2)
        plate(
          c,
          [
            [-0.191, 0.442],
            [0.126, 0.443],
            [0.114, 0.825],
            [-0.199, 0.825],
            [-0.199, 0.736],
            [0.018, 0.736],
            [0.018, 0.571],
            [-0.191, 0.571],
          ],
          0.142,
        );
      if (v === 2) for (let i = 0; i < 3; i++) rod(gold, 0, 0.289 + i * 0.089, 0, 0.073, 0.045).rotateZ(0.32);
      break;
    case "Microphone":
      grip(0.375, 2);
      if (!u) ball(c, 0, 0.46, 0, 0.193, 0.209, 0.188);
      if (u === 1) box(c, 0, 0.478, 0, 0.371, 0.459, 0.261);
      if (u === 2) {
        rod(c, 0, 0.498, 0, 0.163, 0.393);
        hoop(ink, 0, 0.462, 0, 0.264, 0.253, 0.326);
      }
      for (let i = -2; i <= 2; i++)
        box(
          ink,
          0,
          0.47 + i * 0.053,
          [0.171 - 0.011 * i * i, 0.139, 0.161][u],
          0.242 - 0.014 * i * i,
          0.027,
          0.043,
        );
      if (!v)
        flex(h.group(g), {
          mode: "bend",
          pivot: [0, -0.28, 0],
          axis: "y",
          length: -0.238,
          strength: 0.28,
          rate: 12,
        });
      if (!v)
        curve(
          ink,
          [
            [0, -0.287],
            [0.087, -0.492],
            [-0.102, -0.53],
            [-0.19, -0.414],
          ],
          0.022,
        );
      if (v === 1) rod(mint, 0, -0.26, 0, 0.086, 0.075);
      if (v === 2) {
        box(cream, 0, 0.246, 0, 0.29, 0.182, 0.192);
        star(red, 0, 0.25, 0.102, 0.073);
      }
      break;
    case "Controller":
      box(c, 0, 0.276, 0, 0.632, 0.329, 0.201);
      for (const d of sides) {
        if (!u) ball(c, d * 0.236, 0.211, 0, 0.14, 0.219, 0.128).rotateZ(d * 0.438);
        if (u === 1) box(ink, 0, 0.266, 0.106, 0.582, 0.211, 0.025);
        if (u === 2) rod(red, d * 0.194, 0.435, 0, 0.074, 0.052);
        disk(red, 0.165 + d * 0.061, 0.282 + d * 0.037, 0.117, 0.052);
        if (v === 0) box(cream, -0.172, 0.276, 0.112, 0.061, 0.171, 0.054).rotateZ(d > 0.1 ? 1.571 : 0);
      }
      if (v === 1) {
        disk(ink, -0.173, 0.281, 0.169, 0.061, 0.202);
        ball(cream, -0.171, 0.281, 0.249, 0.091, 0.091, 0.072);
      }
      if (v === 2) {
        disk(cream, -0.171, 0.276, 0.165, 0.091, 0.097);
        box(ink, -0.172, 0.279, 0.213, 0.138, 0.034, 0.021).rotateZ(-0.67);
      }
      break;
    case "Flag":
      grip(1.174);
      gem(gold, 0, 1.175, 0, 0.083, 0.127, 0.074);
      flex(h.group(g), {
        mode: "bend",
        pivot: [0, 0.886, 0],
        axis: "x",
        length: u === 1 ? -0.81 : -0.675,
        strength: 0.31,
        rate: 9,
        wind: 1,
      });
      plate(
        c,
        u === 1
          ? [
              [0, 0.614],
              [-0.81, 0.881],
              [0, 1.147],
            ]
          : [
              [-0.01, 0.629],
              [-0.676, 0.587],
              [u === 0 ? -0.496 : -0.667, 0.871],
              [-0.675, 1.116],
              [-0.01, 1.129],
            ],
        0.036,
        0,
        0,
        0,
        0.006,
        "cloth",
      );
      if (!v)
        for (let i = 0; i < 3; i++)
          for (const d of sides)
            box(cream, -0.133 - i * 0.123, 0.886 + d * 0.069, 0.022, 0.113, 0.116 - i * 0.009, 0.013);
      if (v === 1) skull(cream, -0.262, 0.884, 0.045, 0.145);
      if (v === 2) star(sun, -0.27, 0.874, 0.023, 0.166, 8);
      break;
    case "Trophy":
      rod(gold, 0, 0.071, 0, 0.066, 0.557);
      profile(brass, [
        [0, -0.263],
        [0.149, -0.261],
        [0.13, -0.198],
        [0, -0.166],
      ]);
      if (!u)
        profile(c, [
          [0, 0.201],
          [0.151, 0.252],
          [0.274, 0.511],
          [0.289, 0.653],
          [0.226, 0.653],
          [0.196, 0.491],
          [0, 0.383],
        ]);
      if (u === 1) star(c, 0, 0.517, 0, 0.342);
      if (u === 2) {
        ball(c, 0, 0.47, 0, 0.254, 0.254, 0.254);
        ring(gold, 0, 0.47, 0, 0.269, 0.269, 0.13).rotateY(-0.391);
      }
      for (const d of sides) {
        if (v === 2) hoop(gold, d * 0.238, 0.439, 0, 0.136, 0.163, 0.21);
        else
          for (let i = 0; i < 4; i++)
            ball(gold, d * (0.14 + i * 0.057), 0.26 + i * 0.068, 0, 0.054, v === 1 ? 0.212 : 0.105, 0.053).rotateZ(
              -d * (0.59 + i * 0.13),
            );
        curve(
          gold,
          [
            [0, 0.218],
            [d * 0.221, 0.336],
            [d * 0.292, 0.468],
          ],
          0.022,
        );
      }
      break;
    case "Balloon":
    case "Kite": {
      const kite = name === "Kite";
      flex(g, {
        mode: "swing",
        pivot: [0, 0, 0],
        axis: "y",
        length: 1.39,
        strength: kite ? 0.094 : 0.105,
        rate: kite ? 8 : 5.5,
        wind: 0.85,
      });
      curve(
        cream,
        [
          [0, -0.057],
          [0, 0.212],
          [0, 0.51],
          [0, kite ? 0.867 : 0.715],
        ],
        0.014,
      );
      if (kite) {
        const outline: Point[] =
          u === 0
            ? [
                [0, 0.571],
                [-0.369, 1.089],
                [0, 1.436],
                [0.369, 1.089],
              ]
            : u === 1
              ? [
                  [0, 0.677],
                  [-0.189, 0.975],
                  [-0.487, 0.882],
                  [-0.35, 1.319],
                  [0, 1.169],
                  [0.35, 1.319],
                  [0.487, 0.882],
                  [0.189, 0.975],
                ]
              : [
                  [0, 0.778],
                  [-0.469, 0.667],
                  [0, 1.381],
                  [0.469, 0.667],
                ];
        plate(c, outline, 0.039, 0, 0, 0, 0.006, "cloth");
        for (const d of sides)
          plate(
            gold,
            [
              [0, 0.846],
              [d * 0.291, 1.021],
              [0, 1.156],
            ],
            0.01,
            0,
            0,
            0.026,
          );
        rod(wood, 0, 1.011, 0.042, 0.018, 0.528);
        flex(h.group(g), {
          mode: "bend",
          pivot: [0, 0.598, 0],
          axis: "y",
          length: -0.475,
          strength: 0.38,
          wind: 0.95,
          rate: 10,
        });
        if (!v)
          for (const d of sides)
            curve(
              c,
              [
                [0, 0.6],
                [d * 0.159, 0.398],
                [d * 0.148, 0.122],
              ],
              0.032,
            );
        if (v === 1) {
          curve(
            c,
            [
              [0, 0.6],
              [-0.08, 0.51],
              [-0.22, 0.288],
              [-0.28, 0.115],
            ],
            0.017,
            0,
            0,
            0.036,
          );
          for (let i = 0; i < 2; i++) bow(c, -0.22 + i * 0.14, 0.288 + i * 0.222, 0.036, 0.099);
        }
        if (v === 2)
          for (const d of [-1, 0, 1])
            curve(
              c,
              [
                [0, 0.53],
                [d * 0.066, 0.318],
                [d * 0.163, 0.207],
              ],
              0.019,
            );
      } else {
        if (!u)
          profile(
            c,
            [
              [0, 0.717],
              [0.168, 0.819],
              [0.278, 1.044],
              [0.287, 1.211],
              [0.244, 1.32],
              [0.151, 1.398],
              [0, 1.415],
            ],
            0,
            0,
            0,
            "glass",
          );
        if (u === 1) for (const d of sides) ball(c, d * 0.13, 1.085, 0, 0.217, 0.372, 0.211).rotateZ(-d * 0.543);
        if (u === 2) star(c, 0, 1.07, 0, 0.411);
        rod(c, 0, u === 2 ? 0.786 : 0.746, 0, 0.062, u === 2 ? 0.268 : 0.188, 0.42);
        if (!v) bow(red, 0, 0.692, 0.021, 0.123);
        if (v === 1)
          for (let i = 0; i < 3; i++)
            plate(
              i % 2 ? red : sun,
              [
                [0, 0],
                [-0.164, -0.04],
                [0, -0.114],
              ],
              0.01,
              0,
              0.673 - i * 0.142,
            );
        if (v === 2)
          for (let i = 0; i < 5; i++) ball(i % 2 ? red : cream, 0, 0.639 - i * 0.089, 0, 0.046, 0.046, 0.046);
      }
      break;
    }
    case "Potion": {
      const p: Point[][] = [
        [
          [0, 0.127],
          [0.155, 0.14],
          [0.228, 0.23],
          [0.246, 0.33],
          [0.179, 0.441],
          [0.088, 0.485],
        ],
        [
          [0, 0.108],
          [0.204, 0.108],
          [0.212, 0.213],
          [0.091, 0.484],
        ],
        [
          [0, 0.116],
          [0.126, 0.143],
          [0.124, 0.432],
          [0.091, 0.484],
        ],
      ];
      profile("#8ee9f1", [...p[u], [0.096, 0.528], [0, 0.529]], 0, 0, 0, "clearGlass", u === 1 ? 6 : 18);
      // Keep the meniscus within the narrowest shoulder of each vessel
      // at the maximum tilt. The clear shell remains fixed in the palm.
      const fill = h.group(g);
      const top = [0.342, 0.296, 0.37][u];
      flex(fill, { mode: "level", pivot: [0, top, 0], strength: [0.137, 0.086, 0.071][u], rate: 8 });
      const radius = [0.212, 0.128, 0.097][u];
      // Leave clearance for the lower edge of the fill as it tilts.
      const base = [0.148, 0.122, 0.145][u];
      profile(
        c,
        [
          [0, base],
          [radius * 0.52, base + 0.023],
          [radius * 0.88, 0.24],
          [radius, top - 0.012],
          [radius * 0.944, top],
          [0, top],
        ],
        0,
        0,
        0,
        "glass",
      );
      for (const d of sides)
        ball(white, d * radius * 0.43, top - (d === 1 ? 0.028 : 0.06), radius * 0.81, 0.018, 0.018, 0.018);
      h.attach(g);
      rod(gold, 0, 0.512, 0, 0.128, 0.057);
      if (!v) rod(wood, 0, 0.591, 0, 0.087, 0.122, 1.15);
      if (v === 1) gem(cream, 0, 0.627, 0, 0.124, 0.165, 0.116);
      if (v === 2)
        flex(h.group(g), {
          mode: "bend",
          pivot: [0, 0.539, 0],
          length: 0.18,
          strength: 0.23,
          rate: 16,
          wind: 0.54,
        });
      if (v === 2) for (const d of sides) ball(leaf, d * 0.068, 0.598, 0, 0.065, 0.134, 0.052).rotateZ(-d * 0.844);
      h.attach(g);
      star(white, -0.061, 0.281, [0.227, 0.154, 0.105][u], 0.067, 4);
      break;
    }
    case "Frying pan":
      grip(0.388);
      if (u === 1) box(c, 0, 0.616, 0, 0.608, 0.571, 0.118);
      else disk(c, 0, 0.619, 0, 0.32, 0.122);
      if (u === 2) hoop(brass, 0, 0.619, 0.06, 0.311, 0.311, 0.295);
      if (!v) {
        ball(white, 0, 0.601, 0.064, 0.239, 0.196, 0.041);
        ball(sun, -0.021, 0.628, 0.1, 0.103, 0.084, 0.057);
      }
      if (v === 1) {
        for (let i = 0; i < 3; i++)
          disk(i % 2 ? brass : wood, 0, 0.58 + i * 0.036, 0.086 + i * 0.049, 0.201, 0.048);
        box(sun, 0, 0.651, 0.211, 0.1, 0.081, 0.039);
      }
      if (v === 2)
        for (const d of [-1, 0, 1])
          curve(
            red,
            [
              [-0.186, 0],
              [-0.082, 0.024],
              [0.087, -0.031],
              [0.183, 0],
            ],
            0.047,
            0,
            0.616 + d * 0.119,
            0.089,
          );
      break;
    case "Umbrella": {
      grip(1.414);
      const rim = [1.061, 1.152, 0.941][u];
      flex(h.group(g), {
        mode: "bend",
        pivot: [0, 1.371, 0],
        length: rim - 1.371,
        rate: 15,
        wind: 0.76,
        strength: 0.114,
      });
      for (let i = 0; i < 8; i++) {
        const path = () => {
          const points = [];
          for (let row = 0; row < 6; row++)
            for (let j = 0; j < 7; j++) {
              const t = row / 5,
                theta = (tau * j) / 48;
              const r = 0.599 * t,
                y =
                  1.371 -
                  (1.371 - rim) * (u === 1 ? t : t * t) -
                  (u === 0 ? 0.078 * Math.sin((Math.PI * j) / 6) * t ** 6 : 0);
              points.push(r * Math.sin(theta), y, r * Math.cos(theta));
            }
          const geo = new T.PlaneGeometry(1, 1, 6, 5);
          geo.setAttribute("position", new T.Float32BufferAttribute(points, 3));
          geo.computeVertexNormals();
          return geo;
        };
        const panel = h.part(h.shape("umbrella" + u, path), v === 0 && i % 2 ? cream : c, 0, 0, 0, 1, 1, 1);
        panel.rotateY((tau * i) / 8);
        mark(panel, "cloth");
        const a = (i * tau) / 8;
        if (v === 1)
          ball(
            cream,
            0.478 * Math.sin(a),
            1.371 - (1.371 - rim) * (u === 1 ? 0.8 : 0.64),
            0.478 * Math.cos(a),
            0.073,
            0.052,
            0.073,
          );
        if (v === 2) ball(gold, 0.599 * Math.sin(a), rim, 0.599 * Math.cos(a), 0.035, 0.044, 0.035);
      }
      if (v === 2) ring(gold, 0, rim - 0.008, 0, 0.601, 0.601, 0.133);
      break;
    }
    case "Lollipop":
      grip(0.54, 0, cream);
      if (!u) {
        disk(c, 0, 0.706, 0, 0.294, 0.132);
        const coil: Point[] = Array.from({ length: 39 }, (_, i) => polar(0.0069 * i, i * 0.429));
        const geo = h.shape(
          "swirl",
          () =>
            new T.TubeGeometry(
              new T.CatmullRomCurve3(coil.map(([x, y]) => new T.Vector3(x, y, 0))),
              64,
              0.021,
              6,
              false,
            ),
        );
        h.part(geo, cream, 0, 0.706, 0.065, 1, 1, 1);
      }
      if (u === 1) for (const d of sides) ball(c, d * 0.11, 0.672, 0, 0.167, 0.263, 0.087).rotateZ(-d * 0.517);
      if (u === 2) {
        star(c, 0, 0.698, 0, 0.328, 7);
        disk(sun, 0, 0.698, 0.068, 0.138);
      }
      if (!v)
        flex(h.group(g), {
          mode: "bend",
          pivot: [0, 0.381, 0],
          length: -0.137,
          strength: 0.28,
          rate: 13,
          wind: 0.63,
        });
      if (!v) bow(red, 0, 0.381, 0, 0.137);
      if (v === 1)
        for (const d of sides)
          rod(cream, 0, 0.698 + d * 0.282, 0, 0.109, 0.225, 0.197).rotateZ(d === 1 ? Math.PI : 0);
      if (v === 2)
        for (const d of [-1, 0, 1]) ball(white, d * 0.103, 0.622, 0.087, 0.054, 0.163 + d * 0.041, 0.024);
      break;
    case "Tennis racket":
      grip(0.496);
      if (u === 2) disk(c, 0, 0.721, 0, 0.313, 0.064);
      else hoop(c, 0, 0.743, 0, 0.277, 0.345, 0.26);
      if (u === 1)
        for (const d of sides)
          curve(
            c,
            [
              [0, 0.321],
              [d * 0.228, 0.572],
              [d * 0.265, 0.721],
            ],
            0.031,
          );
      for (let i = -2; i <= 2; i++) {
        const r = Math.sqrt(0.27 ** 2 - (i * 0.104) ** 2);
        for (const d of v === 2 ? [1] : sides) {
          const t = (v === 1 ? 0.785 : 0) + (d === 1 ? 0 : 1.571);
          box(
            u === 2 ? cream : steel,
            -Math.sin(t) * i * 0.104,
            0.743 + Math.cos(t) * i * 0.104,
            u === 2 ? 0.038 : d * 0.004,
            2 * r,
            v === 2 ? 0.046 : 0.018,
            0.012,
          ).rotateZ(t);
        }
      }
      break;
    case "Skateboard":
    case "Snowboard": {
      const snow = name === "Snowboard";
      g.position.z = 0.314 + (h.a.gloves === 1 ? 0.07 : 0);
      const y = 0.156;
      const outline: Point[] = [
        [-0.21, -0.575],
        [-0.177, -0.693],
        [0, u === 2 ? -0.49 : -0.749],
        [0.177, -0.693],
        [0.21, -0.575],
        [u === 1 ? 0.153 : 0.203, 0.029],
        [0.217, 0.59],
        [0.147, 0.699],
        [0, 0.745],
        [-0.147, 0.699],
        [-0.217, 0.59],
        [u === 1 ? -0.153 : -0.203, 0.029],
      ];
      plate(c, outline, 0.072, 0, y, 0, 0.017, "wood");
      for (const d of sides) {
        if (snow) box(ink, 0, y + d * 0.412, 0.099, 0.341, 0.123, 0.114).rotateZ(0.336 * d);
        else {
          rod(steel, 0, y + d * 0.479, 0.089, 0.031, 0.437).rotateZ(1.571);
          for (const j of sides) rod(cream, 0.181 * j, y + d * 0.479, 0.098, 0.086, 0.079).rotateZ(1.571);
        }
      }
      if (!v && !snow) flame(red, 0, y - 0.193, 0.078, 0.147);
      else if (!v) for (const d of sides) gem(cream, 0.067 * d, y, 0.07, 0.116, 0.221, 0.017);
      else if (v === 1 && !snow) skull(cream, 0, y, 0.083, 0.152);
      else if (v === 1 || !snow) bolt(gold, 0, y, 0.074, 0.163);
      else star(sun, 0, y, 0.079, 0.183, 9);
      break;
    }
    case "Lasso":
    case "Key": {
      const key = name === "Key";
      if (key) rod(c, 0, -0.022, 0, 0.054, 0.908);
      else {
        grip(0.282);
        if (u === 2) rod(c, 0, 0.314, 0, 0.045, 0.148);
        flex(h.group(g), {
          mode: "bend",
          pivot: [0, 0.262, 0],
          length: 0.697,
          rate: 9,
          strength: 0.127,
          wind: 0.1,
        });
      }
      if (key && u !== 0) rod(c, 0, 0.53, 0, 0.054, 0.234);
      if (key && u === 2)
        for (const d of sides) {
          box(c, d * 0.184, 0.786, 0, 0.055, 0.364, 0.058);
          box(c, 0, 0.771 + d * 0.162, 0, 0.418, 0.058, 0.061);
        }
      else if ((key && u === 0) || (!key && u === 2))
        for (const d of sides)
          curve(
            c,
            [
              [0, 0.368],
              [d * 0.291, 0.701],
              [d * 0.192, 0.941],
              [0, 0.827],
            ],
            0.039,
          );
      else if (key)
        for (let i = 0; i < 3; i++) {
          const [x, y] = polar(0.164, (i * tau) / 3);
          hoop(c, x, 0.777 + y, 0, 0.13);
        }
      else for (let i = 0; i < (u === 1 ? 3 : 1); i++) hoop(c, 0.021 * i, 0.599, 0.053 * i, 0.261, 0.38, 0.231);
      if (key) {
        if (v === 2) bolt(c, -0.096, -0.332, 0, 0.149);
        else
          for (const d of v === 0 ? [-1] : sides)
            for (let i = 0; i < 2; i++) box(c, d * 0.071, -0.433 + i * 0.137, 0, 0.244 - 0.073 * i, 0.07, 0.079);
      } else if (!v) wrap(wood, 0, 0.202, 0.056, 0.119);
      else if (v === 1) bow(red, 0, 0.277, 0.056, 0.138);
      else star(gold, 0, 0.259, 0.054, 0.131);
      break;
    }
    case "Compass":
    case "Magnifier": {
      const glass = name === "Magnifier",
        y = glass ? 0.676 : 0.394;
      if (glass) grip(0.404);
      else {
        disk(c, 0, y, 0, 0.297, 0.12);
        disk(cream, 0, y, 0.058, 0.244);
      }
      if (u === 2)
        profile(
          c,
          [
            [0.26, -0.046],
            [0.311, -0.046],
            [0.311, 0.046],
            [0.26, 0.046],
            [0.26, -0.046],
          ],
          0,
          y,
          0,
          "metal",
          6,
        ).rotateX(1.571);
      else hoop(c, 0, y, 0.021, 0.285, 0.285, 0.398);
      if (u === 1)
        for (let i = 0; i < 12; i++) {
          const [x, z] = polar(0.311, (tau * i) / 12);
          box(brass, x, y + z, 0.029, 0.074, 0.113, 0.091).rotateZ((-tau * i) / 12);
        }
      if (glass) {
        ball("#72b9cf", 0, y, 0, 0.274, 0.274, 0.041);
        if (!v) for (let i = 0; i < 3; i++) hoop(ink, 0, y, 0.043, 0.061 + i * 0.04, 0.085 + i * 0.043, 0.022);
        if (v === 1) {
          ball(red, 0, y, 0.041, 0.102, 0.141, 0.06);
          for (const d of sides)
            for (const t of [-1, 0, 1])
              box(ink, d * 0.117, y + t * 0.072, 0.048, 0.087, 0.023, 0.029).rotateZ(0.21 * t * d);
        }
        if (v === 2) gem(gold, 0, y, 0.054, 0.113, 0.201, 0.049);
      } else {
        const dial = h.group(g);
        flex(dial, { mode: "swing", rotation: "z", pivot: [0, y, 0], strength: 0.87, rate: 8 });
        if (!v) gem(red, 0, y, 0.116, 0.065, 0.213, 0.027).rotateZ(0.61);
        if (v === 1) star(ink, 0, y, 0.103, 0.218, 8);
        if (v === 2) {
          disk(ink, 0, y, 0.107, 0.174);
          disk(cream, 0.071, y + 0.052, 0.137, 0.128);
        }
        h.attach(g);
        hoop(brass, 0, y + 0.338, 0, 0.071);
      }
      break;
    }
    case "Camera": {
      g.position.z = 0.324 + (h.a.gloves === 1 ? 0.07 : 0);
      const lug = u === 2 ? -0.213 : -0.294;
      const strap = h.group(g);
      flex(strap, { mode: "bend", pivot: [lug, 0.146, 0], length: -0.504, strength: 0.213, rate: 9 });
      mark(
        curve(
          bark,
          [
            [lug, 0.172],
            [lug - 0.107, 0.058],
            [lug - 0.12, -0.201],
            [lug, -0.333],
            [lug + 0.073, -0.183],
            [lug, 0.172],
          ],
          0.024,
        ),
        "leather",
      );
      h.attach(g);
      const r = [0.161, 0.124, 0.199][v],
        z = [0.212, 0.319, 0.193][v];
      box(c, 0, 0.184, 0, u === 2 ? 0.456 : 0.653, u === 1 ? 0.548 : 0.39, 0.263);
      if (u === 0) {
        box(ink, -0.214, 0.383, 0, 0.166, 0.1, 0.156);
        box(cream, 0.207, 0.289, 0.141, 0.127, 0.083, 0.028);
      }
      if (u === 1) {
        box(ink, 0, -0.018, 0.144, 0.437, 0.051, 0.034);
        box(cream, 0, -0.115, 0.161, 0.309, 0.177, 0.02);
      }
      if (u === 2) box(ink, 0, 0.176, 0.082, 0.48, 0.405, 0.094);
      disk(ink, 0, 0.204, (z + 0.18) / 2, r, z - 0.04);
      hoop(silver, 0, 0.204, z + 0.073, r * 0.83, r * 0.83, 0.191);
      mark(ball("#405883", 0, 0.204, z + 0.071, r * 0.711, r * 0.711, v === 2 ? 0.138 : 0.057), "glass");
      ball(white, -0.039, 0.245, z + (v === 2 ? 0.191 : 0.123), 0.035, 0.035, 0.021);
      break;
    }
    case "Skull":
      skull(c, 0, 0.348, 0, 0.268);
      if (u === 0)
        for (const d of sides)
          curve(
            cream,
            [
              [d * 0.13, 0.512],
              [d * 0.302, 0.61],
              [d * 0.278, 0.796],
            ],
            0.079,
            0,
            0,
            0,
            0.006,
          );
      if (u === 1) for (const d of [-1, 0, 1]) star(red, d * 0.159, 0.614 - 0.068 * Math.abs(d), 0.061, 0.119, 6);
      if (u === 2) {
        ball(red, 0, 0.586, 0.009, 0.279, 0.123, 0.142);
        bow(red, -0.241, 0.562, 0.013, 0.097);
      }
      if (v)
        for (const d of sides)
          if (v === 1) gem(mint, d * 0.111, 0.357, 0.083, 0.065, 0.094, 0.026);
          else flame(red, d * 0.108, 0.317, 0.089, 0.069);
      break;
    case "Cane":
      mark(rod(c, 0, -0.433, 0, 0.054, 1.211, 1.244), "wood");
      rod(brass, 0, -1.036, 0, 0.064, 0.074);
      rod(brass, 0, 0.17, 0, 0.088, 0.058);
      if (!u)
        curve(
          c,
          [
            [0, 0.164],
            [-0.077, 0.292],
            [-0.246, 0.266],
            [-0.304, 0.143],
          ],
          0.061,
        );
      if (u === 1) ball(gold, 0, 0.271, 0, 0.119, 0.119, 0.119);
      if (u === 2) gem(mint, 0, 0.285, 0, 0.143, 0.201, 0.139);
      if (v === 1) wrap(bark, 0, -0.861, 0.062, 0.559, 6);
      if (v === 2) for (let i = 0; i < 4; i++) rod(brass, 0, -0.833 + i * 0.16, 0, 0.084, 0.077);
      break;
    case "Paintbrush":
      grip(0.501, 0, c);
      rod(silver, 0, 0.517, 0, 0.127, 0.171);
      flex(h.group(g), { mode: "bend", pivot: [0, 0.593, 0], length: 0.35, rate: 18, strength: 0.148 });
      if (!u)
        profile(
          cream,
          [
            [0, 0.543],
            [0.106, 0.578],
            [0.128, 0.704],
            [0.087, 0.809],
            [0, 0.938],
          ],
          0,
          0,
          0,
          "cloth",
        );
      if (u === 1) box(cream, 0, 0.741, 0, 0.288, 0.344, 0.163);
      if (u === 2)
        for (let i = -2; i <= 2; i++) ball(cream, i * 0.068, 0.742, 0, 0.066, 0.212, 0.079).rotateZ(-i * 0.217);
      if (v === 0) {
        if (!u) rod(c, 0, 0.847, 0, 0.111, 0.219, 0.026);
        else box(c, 0, 0.867, 0, u === 1 ? 0.297 : 0.457, 0.129, 0.177);
      }
      if (v === 1) for (const d of sides) rod(c, 0, 0.678 + d * 0.055, 0, 0.161, 0.055);
      if (v === 2)
        for (let i = -1; i <= 1; i++)
          ball(c, i * 0.079, 0.766, 0.091, 0.044, 0.11 + 0.061 * (1 - Math.abs(i)), 0.047);
      break;
    case "Drumstick":
      grip(0.832, v, c);
      rod(c, 0, 0.466, 0, 0.068, 0.742, 0.48);
      if (u === 2)
        flex(h.group(g), { mode: "bend", pivot: [0, 0.824, 0], length: 0.32, rate: 22, strength: 0.16 });
      if (u < 2)
        ball(cream, 0, 0.881, 0, u === 1 ? 0.162 : 0.066, u === 1 ? 0.155 : 0.101, u === 1 ? 0.162 : 0.073);
      else
        for (let i = -3; i <= 3; i++)
          curve(
            silver,
            [
              [0, 0.792],
              [i * 0.038, 1.144],
            ],
            0.014,
          );
      break;
    case "Boomerang": {
      const n = 2 + u;
      for (let i = 0; i < n; i++) {
        const t = u ? (tau * i) / n : i ? 2.613 : 0.53;
        plate(
          c,
          [
            [-0.089, -0.091],
            [0.08, -0.069],
            [0.119, 0.439],
            [0.082, 0.64],
            [-0.06, 0.611],
            [-0.099, 0.32],
          ],
          0.092,
        ).rotateZ(t);
        for (let j = 0; j < (v === 0 ? 1 : 3); j++) {
          const [x, y] = polar(0.54 - 0.093 * j, -t);
          if (v === 2) ball(cream, x, y, 0.053, 0.037, 0.037, 0.019);
          else box(v === 0 ? gold : cream, x, y, 0.054, 0.176, v === 0 ? 0.158 : 0.038, 0.019).rotateZ(t);
        }
      }
      break;
    }
    case "Guitar": {
      g.position.z = 0.352 + (h.a.gloves === 1 ? 0.07 : 0);
      const profile: Point[] =
        u === 0
          ? [
              [0, -0.639],
              [0.173, -0.599],
              [0.284, -0.452],
              [0.291, -0.307],
              [0.196, -0.128],
              [0.244, 0.073],
              [0.198, 0.212],
              [0.098, 0.265],
              [0, 0.275],
            ]
          : u === 1
            ? [
                [0, -0.618],
                [0.233, -0.549],
                [0.294, -0.328],
                [0.174, -0.038],
                [0.264, 0.251],
                [0.13, 0.161],
                [0.087, 0.239],
                [0, 0.272],
              ]
            : [
                [0, -0.251],
                [0.381, -0.624],
                [0.091, 0.182],
                [0, 0.253],
              ];
      plate(
        c,
        [
          ...profile,
          ...profile
            .slice(1, -1)
            .reverse()
            .map(([x, y]): Point => [-x, y]),
        ],
        0.143,
        0,
        0,
        0,
        0.018,
        "wood",
      );
      box(wood, 0, 0.527, 0, 0.121, 0.933, 0.129);
      if (!u) disk(ink, 0, -0.106, 0.093, 0.127, 0.026);
      else for (const d of sides) box(silver, 0, -0.118 + d * 0.082, 0.099, 0.239, 0.076, 0.032);
      box(bark, 0, -0.329, 0.092, 0.21, 0.063, 0.033);
      box(c, 0, 1.036, 0, 0.164, 0.301, 0.129).rotateZ(v === 1 ? 0.206 : 0);
      const strap = h.group(g);
      flex(strap, { mode: "bend", pivot: [-0.18, -0.1, 0], axis: "x", length: -0.306, strength: 0.286, rate: 10 });
      mark(
        curve(
          bark,
          [
            [-0.056, 0.309],
            [-0.372, 0.177],
            [-0.476, -0.255],
            [-0.408, -0.519],
            [-0.23, -0.492],
          ],
          0.036,
        ),
        "leather",
      );
      h.attach(g);
      for (const d of sides) {
        const x = d * 0.028;
        const wire = h.group(g);
        flex(wire, { mode: "swing", rotation: "y", pivot: [x, 0, 0.088], strength: 0.414, rate: 23 + d });
        h.tube(
          [
            [x, -0.329, 0.104, 0.007],
            [x, 0.36, 0.132, 0.007],
            [x, 1.064, 0.065, 0.007],
          ],
          cream,
        );
        h.attach(g);
        if (v === 2) gem(gold, d * 0.077, 1.178, 0, 0.059, 0.139, 0.079);
        for (let i = 0; i < 3; i++)
          if (v !== 1 || d === 1) ball(silver, d * 0.109, 0.936 + i * 0.094, 0, 0.048, 0.036, 0.044);
      }
      break;
    }
    case "Pizza":
      flex(g, { mode: "bend", pivot: [0, 0.163, 0], length: 0.577, strength: 0.106, rate: 11 });
      plate(
        c,
        u === 2
          ? [
              [-0.301, 0.131],
              [0.301, 0.131],
              [0.302, 0.744],
              [-0.302, 0.744],
            ]
          : [
              [0, 0.068],
              [-0.347, 0.721],
              [0.333, 0.721],
            ],
        0.099,
        0,
        0,
        0,
        0.014,
        "ceramic",
      );
      curve(
        wood,
        [
          [-0.309, 0.718],
          [0, 0.748],
          [0.315, 0.721],
        ],
        u === 1 ? 0.102 : 0.058,
        0,
        0,
        0.061,
      );
      for (const [x, y] of [
        [0, 0.352],
        [-0.124, 0.595],
        [0.129, 0.579],
      ]) {
        if (!v) disk(red, x, y, 0.079, 0.079);
        if (v === 1) ball(leaf, x, y, 0.066, 0.044, 0.089, 0.031).rotateZ(-0.614);
        if (v === 2) {
          box(cream, x, y - 0.037, 0.077, 0.047, 0.087, 0.04);
          ball(cream, x, y + 0.012, 0.083, 0.079, 0.057, 0.036);
        }
      }
      break;
    case "Crystal ball":
      rod(brass, 0, 0.161, 0, 0.213, 0.099);
      mark(ball(c, 0, 0.449, 0, 0.281, 0.281, 0.281), "glass");
      for (const d of sides) {
        if (!u)
          curve(
            gold,
            [
              [d * 0.12, 0.164],
              [d * 0.226, 0.244],
              [d * 0.278, 0.395],
            ],
            0.042,
            0,
            0,
            0.066,
            0.006,
          );
        if (u === 1)
          for (let i = 0; i < 3; i++)
            ball(leaf, d * (0.06 + i * 0.068), 0.236, 0.154, 0.049, 0.146, 0.052).rotateZ(-d * i * 0.539);
        if (u === 2) rod(gold, d * 0.224, 0.233, 0, 0.067, 0.273);
      }
      flex(h.group(g), {
        mode: "swing",
        rotation: "z",
        pivot: [0, 0.449, 0],
        strength: v === 2 ? 0.149 : 0.338,
        rate: 6,
        wind: 0.74,
      });
      if (v === 0)
        for (const d of [-1, 0, 1]) star(cream, d * 0.119, 0.46 + d * 0.068, 0.273 - 0.03 * Math.abs(d), 0.078, 4);
      if (v === 1) {
        disk(cream, 0, 0.449, 0.277, 0.172);
        disk(c, 0.058, 0.49, 0.302, 0.138);
      }
      if (v === 2) {
        ball(cream, 0, 0.443, 0.269, 0.162, 0.109, 0.038);
        gem(ink, 0, 0.441, 0.303, 0.043, 0.117, 0.018);
      }
      break;
    case "Hourglass":
      for (const d of sides) {
        rod(wood, 0, 0.441 + d * 0.281, 0, 0.245, 0.068);
        if (u !== 1) rod(gold, d * 0.188, 0.442, 0, 0.032, 0.547);
        if (u === 1)
          curve(
            gold,
            [
              [d * 0.183, 0.172],
              [d * 0.118, 0.45],
              [d * 0.198, 0.718],
            ],
            0.029,
          );
        if (u === 2)
          for (let i = 0; i < 3; i++)
            gem(gold, d * (0.207 + i * 0.039), 0.447 + i * 0.042, 0, 0.059, 0.149, 0.061).rotateZ(-d * 0.32);
        mark(
          rod("#7ecdd2", 0, 0.44 + d * 0.125, 0, 0.161, 0.249, 0.139).rotateZ(d === 1 ? Math.PI : 0),
          "clearGlass",
        );
        const fill = d === 1 ? 2 - v : v;
        if (fill) {
          const sand = h.group(g);
          flex(sand, { mode: "level", pivot: [0, 0.44 + d * 0.226, 0], strength: 0.049, rate: 6 });
          rod(c, 0, 0.44 + d * (0.247 - 0.049 * fill), 0, 0.139, fill * 0.098, 1 - 0.398 * fill).rotateZ(
            d === 1 ? Math.PI : 0,
          );
          h.attach(g);
        }
      }
      if (v === 2) ball(c, 0, 0.462, 0, 0.023, 0.023, 0.02);
      break;
    case "Sunflower":
      flex(g, { mode: "bend", pivot: [0, 0.16, 0], length: 0.605, strength: 0.154, rate: 9, wind: 0.87 });
      curve(
        leaf,
        [
          [0, -0.109],
          [0, 0.147],
          [0.021, 0.441],
          [0, 0.747],
        ],
        0.034,
      );
      for (let i = 0; i < (u === 2 ? 18 : 10); i++) {
        const t = (tau * i) / (u === 2 ? 18 : 10);
        const [x, y] = polar(u === 2 && i % 2 ? 0.147 : 0.184, t);
        ball(c, x, 0.773 + y, (i % 2) * 0.021, u === 1 ? 0.043 : 0.079, u === 1 ? 0.195 : 0.136, 0.052).rotateZ(
          -t,
        );
      }
      disk(wood, 0, 0.773, 0.063, 0.149, 0.078);
      if (!k.low)
        for (let i = 0; i < 12; i++) {
          const [x, y] = polar(0.109, (i * tau) / 12);
          ball(brass, x, 0.773 + y, 0.106, 0.016, 0.016, 0.009);
        }
      if (!v) for (const d of sides) ball(leaf, d * 0.109, 0.416, 0, 0.083, 0.167, 0.051).rotateZ(-d * 0.889);
      if (v === 1) wrap(leaf, 0, 0.178, 0.072, 0.431);
      if (v === 2) bow(red, 0, 0.387, 0, 0.163);
      break;
  }
}
