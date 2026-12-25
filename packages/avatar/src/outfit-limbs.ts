import { flex } from "./physics";
import { type Group } from "three";
import { type Kit, cream, ink, silver, wood, gold } from "./kit";
import { proportion, options, tint } from "./catalog";
import { shade, tailor } from "./tailoring";
const sides = [-1, 1];
export function armDetail(k: Kit, arm: Group, s: number) {
  const { root, side, item, style, box, rod, gem, star, hoop, ring, mark, plate, tube, ball, group, a } =
    tailor(k);
  function trim(i: number, r: number) {
    for (let j = -1; j <= 1; j++) {
      if (!i) box(wood, r * 0.54 * j, 0, r * 0.914, 0.064, 0.168, 0.041).rotateY(0.343 * j);
      else if (i === 1) ball(gold, r * 0.54 * j, 0, r * 0.916, 0.043, 0.046, 0.041);
      else box(cream, 0.076 * j, 0, r * 0.952, 0.038, 0.15, 0.052).rotateZ(0.574 * (j ? 1 : -1));
    }
  }
  if (a.shoulders) {
    const { name, c, g } = item("shoulders", root, s * (side - 0.047), 0.031, 0.027);
    const { first, second, u, v } = style("shoulders");
    g.userData.surface = a.shoulders === 3 || a.shoulders === 4 ? "cloth" : "metal";
    const shape = name === "Pauldrons" ? u : 0;
    const paint = shade(c);
    if (!shape) ball(c, 0, 0.059, 0, 0.316, 0.197, 0.319);
    else if (shape === 1)
      plate(
        c,
        0,
        0.056,
        -0.303,
        0.281,
        0.189,
        [
          [-1, -0.36],
          [-0.76, 0.69],
          [0, 1],
          [0.76, 0.69],
          [1, -0.36],
          [0, -1],
        ],
        0.66,
      );
    else for (let j = -1; j <= 1; j++) ball(c, j * 0.154, 0.051, 0, 0.164, 0.201, 0.297);
    ring(paint, 0, 0.005, 0, 0.284, 0.29, 0.309);
    if (name === "Pauldrons") mark(second, 0, 0.063, 0.314, 0.105);
    if (name === "Spikes") {
      mark(first, 0.091 * s, 0.246, 0.048, 0.189, silver);
      trim(v, 0.312);
    }
    if (name === "Epaulettes") {
      for (let j = -2; j <= 2; j++) {
        const fringe = group(g);
        flex(fringe, {
          pivot: [0.078 * j, 0, 0.251],
          axis: "y",
          length: -0.195,
          rate: 15 + j * 0.96,
          strength: 0.251,
          wind: 0.218,
          mode: "swing",
        });
        if (!u) for (const d of sides) rod(gold, 0.076 * j + 0.015 * d, -0.089, 0.244, 0.017, 0.199);
        else if (u === 1) {
          hoop(gold, 0.081 * j, -0.024, 0.255, 0.038);
          hoop(gold, 0.081 * j, -0.107, 0.255, 0.043);
        } else
          plate(gold, 0.078 * j, -0.069, 0.257, 0.038, 0.12, [
            [-1, 1],
            [1, 1],
            [1, -1],
            [0, -0.67],
            [-1, -1],
          ]);
      }
      k.attach(g);
      mark(second, 0, 0.102, 0.297, 0.089);
    }
    if (name === "Petals") {
      for (let j = -2; j <= 2; j++) {
        const petal = group(g);
        flex(petal, {
          pivot: [0.094 * j, 0.122, 0.091],
          axis: "y",
          length: 0.22,
          strength: 0.258,
          rate: 16 + j,
          wind: 0.61,
          mode: "swing",
        });
        if (u === 1) star("#ea5964", 0.091 * j, 0.199, 0.117, 0.092, 7);
        else if (!u) ball(cream, 0.089 * j, 0.181, 0.137, 0.069, 0.158, 0.064).rotateZ(-0.421 * j);
        else gem("#8464df", 0.102 * j, 0.214, 0.089, 0.094, 0.172, 0.079);
      }
      k.attach(g);
      mark(second, s * 0.117, 0.054, 0.293, 0.082);
    }
    if (name === "Bolts") {
      if (u === 0) star(silver, s * 0.111, 0.079, 0.292, 0.115, 6);
      else if (u === 1) mark("Gear", s * 0.111, 0.079, 0.292, 0.134);
      else rod(silver, s * 0.171, 0.113, 0.241, 0.072, 0.238).rotateZ(-s * 0.752);
      for (let i = -1; i <= 1; i++)
        if (!v) ball(gold, -s * 0.112, i * 0.069 + 0.052, 0.298, 0.027, 0.027, 0.025);
        else
          box(v === 1 ? ink : gold, -s * 0.114, i * 0.062 + 0.052, 0.298, 0.116, 0.031, 0.05).rotateZ(
            v === 1 ? 0 : 0.563,
          );
    }
  }
  if (a.wrists) {
    const { name, c, g } = item("wrists", arm, s * 0.286, -0.102, 0.04);
    const { first, second, u, v } = style("wrists");
    g.position.x -= s * 0.2 * (proportion(a, "palmSize") - 1);
    g.scale.multiplyScalar(1 + 0.38 * (proportion(a, "thickness") - 1));
    g.rotation.z = s * 1.292;
    if (name === "Bands" || name === "Cuffs")
      flex(g, {
        pivot: [0, 0, 0],
        rotation: "y",
        strength: name === "Bands" ? 0.253 : 0.109,
        rate: 13,
        mode: "swing",
      });
    g.userData.surface = "leather";
    rod(c, 0, 0, 0, 0.17, 0.196);
    if (name === "Watch") {
      if (u === 1) {
        box(ink, 0, 0, 0.161, 0.188, 0.162, 0.056);
        for (const j of sides) box("#71ebdb", 0.039 * j, 0, 0.191, 0.028, 0.087, 0.022);
      } else {
        mark(first, 0, 0, 0.181, 0.096);
        if (u === 2) star(gold, 0, 0, 0.229, 0.07, 4);
      }
    }
    if (name === "Wraps") {
      if (!u) for (const d of sides) rod(wood, 0, 0.06 * d, 0, 0.178, 0.049);
      else if (u === 1) for (let j = -1; j <= 1; j++) hoop(silver, 0.091 * j, 0, 0.167, 0.056);
      else for (const d of sides) ring(cream, 0, 0.043 * d, 0, 0.173, 0.176, 0.24).rotateX(d * 0.38);
      mark(second, 0.088, 0, 0.159, 0.069);
    }
    if (name === "Studs") mark(first, 0, 0, 0.182, 0.117, silver);
    if (name === "Cuffs") {
      if (!u) ring(silver, 0, 0.071, 0, 0.175, 0.175, 0.273);
      else if (u === 1) box(silver, 0, 0, 0, 0.296, 0.188, 0.297);
      else for (let j = -1; j <= 1; j++) ring(silver, 0, j * 0.063, 0, 0.168, 0.168, 0.175);
    }
    if (name === "Bands") {
      for (let i = 0; i <= u; i++)
        ring(gold, 0, 0.066 * i - 0.033 * u, 0, 0.174, 0.174, 0.254).rotateX(u === 2 ? 0.251 : 0);
      mark(second, 0, 0, 0.183, 0.081);
    }
    if (name === "Watch" || name === "Cuffs" || name === "Studs") {
      const t = group(g);
      t.rotation.y = s * 1.276;
      trim(v, 0.171);
    }
  }
  if (options.shirt[a.shirt] === "Kimono") {
    // Wide kimono cuffs hang below the arm and leave the gripping hand exposed.
    const cuff = group(arm, s * 0.128, -0.068, 0.028);
    const color = tint(a, "shirt");
    cuff.userData.surface = "cloth";
    const hem = a.wrists ? 0.285 : 0.374;
    const drape = (i: number, j: number, offset: number): [number, number, number] => {
      const t = 2 * Math.PI * i;
      return [
        0.021 * s + (0.147 + 0.042 * j + offset) * Math.cos(t),
        0.104 - (0.104 + hem) * j,
        (0.167 + 0.056 * j + offset) * Math.sin(t),
      ];
    };
    const { fabric } = tailor(k);
    fabric(color, 24, 8, (i, j) => drape(i, j, 0));
    fabric(shade(color), 24, 8, (i, j) => drape(1 - i, j, -0.012));
    fabric(gold, 24, 2, (i, j) => drape(i, 0.846 + j * 0.067, 0.006));
    fabric(shade(color), 24, 2, (i, j) => drape(i, 1, -0.012 * j));
    fabric(shade(color), 24, 2, (i, j) => drape(i, 0, -0.012 * (1 - j)));
    flex(cuff, {
      pivot: [0, -0.05, 0],
      axis: "y",
      length: -hem,
      strength: 0.187,
      rate: 12 + s,
      wind: 0.34,
      mode: "bend",
    });
  }
  const { name, c, g } = item("gloves", arm, s * 0.554, -0.151, 0.057);
  g.scale.multiplyScalar(proportion(a, "palmSize"));
  const { u, v, second } = style("gloves");
  g.userData.surface = a.gloves === 3 ? "metal" : "leather";
  if (!a.gloves || a.gloves === 4) {
    const index = a.gloves ? v : u;
    const cap = group(g, -s * 0.152, 0.042, 0);
    cap.rotation.z = s * 1.301;
    if (index === 0) rod(shade(c), 0, 0, 0, 0.189, 0.104, 1.139);
    else
      for (let j = 0; j < 8; j++) {
        const x = Math.sin(j * 0.785) * 0.167,
          z = Math.cos(j * 0.785) * 0.167;
        if (index === 1) ball(cream, x, 0, z, 0.073, 0.071, 0.069);
        else gem(silver, x, 0, z, 0.041, 0.109, 0.063);
      }
    k.attach(g);
    if (!a.gloves) {
      if (!v) for (let i = -1; i <= 1; i++) box(shade(c), i * 0.066, 0, 0.202, 0.025, 0.161, 0.031);
      else mark(v === 1 ? "North star" : "Heart", 0, 0, 0.211, 0.098, cream);
    } else {
      for (let j = -1; j <= 1; j++) ball("#ff9aaa", j * 0.093, 0.06, 0.185, 0.046, 0.061, 0.052);
      if (!u) ball("#ff9aaa", 0, -0.049, 0.212, 0.098, 0.065, 0.041);
      if (u === 1) for (let i = -1; i <= 1; i++) gem(silver, i * 0.108, 0.127, 0.196, 0.035, 0.063, 0.032);
      if (u === 2)
        for (const d of sides)
          tube(
            [
              [0, -0.051, 0.217, 0.03],
              [0.144 * d, -0.089, 0.163, 0.023],
              [0.179 * d, 0.032, 0.137, 0.051],
            ],
            "#ff9aaa",
          );
    }
  }
  if (name === "Boxing") {
    ball(c, s * 0.046, 0, 0, 0.269, 0.264, 0.273);
    if (u === 1)
      for (let j = -1; j <= 1; j++) box(shade(c), s * 0.208, j * 0.094, 0.121, 0.172, 0.033, 0.114);
    if (u === 2) for (let j = -1; j <= 1; j++) ball(ink, s * 0.273, j * 0.103, 0.051, 0.071, 0.064, 0.069);
    mark(second, s * 0.029, 0, 0.273, 0.123);
  }
  if (name === "Claws" || name === "Grippers") {
    for (let j = -1; j <= 1; j++) {
      if (a.gloves === 2) {
        if (!u) rod(cream, 0.253 * s, j * 0.112, 0.098, 0.061, 0.301, 0.013).rotateZ(-s * 1.367);
        else if (u === 1)
          tube(
            [
              [s * 0.129, j * 0.113, 0.127, 0.066],
              [s * 0.323, j * 0.113, 0.081, 0.049],
              [s * 0.354, j * 0.113 - 0.071, 0.005, 0.008],
            ],
            silver,
          );
        else
          plate(silver, s * 0.179, j * 0.119, 0.157, s * 0.292, 0.065, [
            [0, -1],
            [0, 1],
            [1, 0.717],
            [0.788, -0.446],
          ]);
      } else if (!u) {
        if (j) box(silver, 0.249 * s, j * 0.129, 0.138, 0.227, 0.074, 0.094).rotateZ(-s * j * 0.256);
      } else if (u === 1) {
        box(ink, 0.243 * s, j * 0.098, 0.079, 0.226, 0.077, 0.101);
        ball(silver, 0.34 * s, j * 0.098, 0.079, 0.069, 0.057, 0.065);
      } else if (j) {
        box("#df484c", 0.251 * s, j * 0.125, 0, 0.237, 0.092, 0.101);
        box(cream, 0.378 * s, j * 0.125, 0, 0.087, 0.094, 0.106);
      }
    }
    if (name === "Claws") trim(v, 0.221);
    else
      for (let j = -1; j <= 1; j++)
        if (!v) ball(gold, 0.063 * j, 0, 0.219, 0.027, 0.03, 0.032);
        else box(v === 1 ? ink : gold, 0.063 * j, 0, 0.223, 0.028, 0.132, 0.027).rotateZ(v === 1 ? 0 : 0.352);
  }
  if (name === "Magic") {
    hoop(c, 0, 0, 0.212, 0.263);
    if (u === 0) star(gold, 0, 0, 0.236, 0.181, 10);
    else mark(u === 1 ? "Eye" : "North star", 0, 0, 0.243, 0.124);
    mark(second, -s * 0.182, -0.17, 0.221, 0.08);
  }
}
export function bootDetail(k: Kit, leg: Group, s: number) {
  const { a, style, box, ball, gem, hoop, rod, ring, tube, plate, mark, star } = tailor(k);
  const c = tint(a, "feet");
  const { first, second, u, v } = style("feet");
  const name = options.feet[a.feet];
  const cuff = (i: number) => {
    const y = a.feet === 5 ? -0.186 : -0.328;
    if (!i) rod(shade(c), 0, y, 0, 0.279, 0.123, 1.03);
    else
      for (let j = 0; j < 10; j++) {
        const x = 0.25 * Math.sin(0.628 * j),
          z = 0.25 * Math.cos(0.628 * j);
        if (i === 1) ball(cream, x, y, z, 0.084, 0.093, 0.071);
        else gem(silver, x, y, z, 0.047, 0.139, 0.077);
      }
  };
  const lace = (i: number) => {
    for (let j = 0; j < 2; j++) {
      const y = -0.536 - j * 0.067,
        z = 0.341 + 0.097 * j;
      if (!i) for (const d of sides) box(cream, 0, y, z + d * 0.009, 0.28, 0.035, 0.041).rotateZ(d * 0.271);
      else {
        box(wood, 0, y, z, 0.36, 0.064, 0.054);
        if (i === 2) box(gold, 0.049 * s, y, z + 0.034, 0.129, 0.081, 0.047);
      }
    }
  };
  const guard = (i: number) => {
    if (!i) ball(silver, 0, -0.729, 0.385, 0.291, 0.117, 0.177);
    else if (i === 1)
      for (let j = -2; j <= 2; j++) ball(gold, 0.102 * j, -0.721, 0.508 - 0.021 * j * j, 0.04, 0.041, 0.042);
    else for (const d of sides) gem(cream, 0.116 * d, -0.693, 0.496, 0.052, 0.108, 0.037);
  };
  const flash = (i: number) => {
    for (const d of sides) {
      if (!i) {
        for (let j = -1; j <= 1; j++)
          box(cream, 0.238 * d, -0.699 + j * 0.052, 0.347, 0.213, 0.024, 0.029).rotateY(d * 0.721);
      } else if (i === 1) mark("Lightning", 0.207 * d, -0.657, 0.409, 0.101);
      else {
        star(gold, 0.188 * d, -0.69, 0.431, 0.082);
        box(cream, 0.24 * d, -0.69, 0.341, 0.173, 0.033, 0.021).rotateY(d * 0.932);
      }
    }
  };
  if (["Leather", "Sneakers", "High tops", "Hiking"].includes(name)) lace(u);
  if (["Sneakers", "High tops", "Skates", "Cleats", "Springs"].includes(name)) flash(v);
  if (name === "Leather" || name === "Paws") cuff(v);
  if (name === "Snow boots" || name === "Rain") cuff(u);
  if (name === "Greaves" || name === "Hiking") guard(v);
  switch (name) {
    case "Space":
      guard(u);
      if (v === 2) for (let i = -1; i <= 1; i++) ball(gold, 0.114 * i, -0.402, 0.246, 0.041, 0.041, 0.043);
      else mark(second, 0, -0.407, 0.27, 0.091);
      break;
    case "Rain":
      if (!v) for (let i = -1; i <= 1; i++) gem("#77c6ff", i * 0.122, -0.41, 0.254, 0.04, 0.073, 0.031);
      else if (v === 1)
        for (let i = -1; i <= 1; i++)
          ball(cream, i * 0.098, -0.398, 0.224, 0.081, 0.093 - 0.023 * Math.abs(i), 0.066);
      else {
        ball(gold, 0, -0.389, 0.239, 0.127, 0.08, 0.051);
        ball(gold, s * 0.078, -0.315, 0.242, 0.067, 0.066, 0.051);
        box("#f66d29", s * 0.148, -0.313, 0.264, 0.084, 0.044, 0.026);
      }
      break;
    case "Skates":
      if (!u) for (const d of sides) ball(cream, s * 0.315, -0.889, 0.088 + d * 0.242, 0.069, 0.067, 0.079);
      else if (u === 1)
        for (let j = -1; j <= 1; j++) ball(gold, 0, -0.937, 0.099 + j * 0.255, 0.081, 0.087, 0.095);
      else box(silver, 0, -0.949, 0.125, 0.083, 0.138, 0.947);
      break;
    case "Sandals":
      if (!u) for (let j = 0; j < 3; j++) rod(wood, 0, -0.3 - 0.073 * j, 0, 0.283, 0.034);
      else if (u === 1) box(c, 0, -0.632, 0.389, 0.482, 0.137, 0.127);
      else lace(0);
      mark(second, 0.129 * s, -0.438, 0.223, 0.087);
      break;
    case "Slippers":
      if (!u) for (const d of sides) ball("#ee8ea9", d * 0.083, -0.511, 0.419, 0.034, 0.127, 0.037);
      else if (u === 1) for (const d of sides) gem(c, d * 0.157, -0.571, 0.402, 0.097, 0.181, 0.091);
      else for (const d of sides) ball(wood, d * 0.168, -0.575, 0.399, 0.105, 0.106, 0.108);
      mark(second, 0, -0.709, 0.517, 0.087);
      break;
    case "Greaves":
      if (!u) hoop(gold, 0, -0.422, 0.309, 0.136);
      else if (u === 1)
        plate(c, 0, -0.46, 0.312, 0.14, 0.197, [
          [-1, 0.78],
          [0, 1],
          [1, 0.78],
          [0.77, -0.114],
          [0, -1],
          [-0.77, -0.114],
        ]);
      else for (let j = -1; j <= 1; j++) rod(silver, 0.123 * j, -0.46, 0.313, 0.029, 0.308);
      break;
    case "Winged":
      lace(v);
      if (!u)
        for (let j = 0; j < 3; j++)
          plate(gold, 0.301 * s, -0.413 - 0.064 * j, 0.058, s * 0.264, 0.361, [
            [0, 0],
            [0.92, 0.766],
            [0.61, 0.176],
            [0, -0.116],
          ]);
      else if (u === 1)
        plate(ink, 0.31 * s, -0.401, 0.061, s * 0.287, 0.26, [
          [0, 0],
          [0.42, 1],
          [1, 0.866],
          [0.917, -0.52],
          [0.47, -0.27],
          [0.323, -0.79],
        ]);
      else
        for (let j = 0; j < 3; j++)
          gem("#e26737", s * 0.418, -0.337 + 0.048 * j, 0.066, 0.067, 0.211, 0.072).rotateZ(-s * j * 0.36);
      break;
    case "Cleats":
      for (let i = -1; i <= 1; i++)
        if (!u) rod(silver, 0.166 * i, -0.894, 0.478, 0.054, 0.106);
        else if (u === 1) gem(ink, 0.162 * i, -0.852, 0.506, 0.067, 0.115, 0.062);
        else box(ink, 0.159 * i, -0.864, 0.511, 0.101, 0.085, 0.045);
      break;
    case "Cowboy":
      if (!u) star(gold, 0.294 * s, -0.691, -0.224, 0.141);
      else if (u === 1) hoop(gold, 0.303 * s, -0.721, -0.233, 0.119);
      else
        for (const d of sides)
          box(silver, 0.268 * s, -0.677, -0.322 + 0.06 * d, 0.07, 0.082, 0.21).rotateX(-d * 0.337);
      if (v === 2) hoop(cream, 0, -0.353, 0.299, 0.111);
      else
        for (const d of sides)
          for (let i = 0; i < 3; i++)
            box(!v ? cream : gold, d * 0.13, -0.283 - i * 0.083, 0.252, 0.101, 0.023, 0.03).rotateZ(
              d * (v ? 0.754 : 0.316),
            );
      break;
    case "Snow boots":
      if (!v) mark("Bow", 0, -0.528, 0.339, 0.11);
      else if (v === 1) for (let j = -1; j <= 1; j++) hoop(gold, 0.094 * j, -0.55, 0.373, 0.062);
      else box(wood, 0, -0.532, 0.358, 0.312, 0.076, 0.091);
      break;
    case "Ski boots":
      if (u === 0) box(c, 0, -0.847, 0.88, 0.464, 0.092, 0.264).rotateX(-0.41);
      else if (u === 1) ball(c, 0, -0.859, 0.898, 0.276, 0.088, 0.186);
      else for (const d of sides) box(c, 0.124 * d, -0.886, 0.91, 0.152, 0.088, 0.327).rotateY(d * 0.25);
      for (let j = -1; j <= 1; j++)
        if (!v) ball(gold, 0.128 * j, -0.821, 0.689, 0.039, 0.036, 0.034);
        else
          box(v === 1 ? ink : gold, 0.119 * j, -0.834, 0.682, 0.061, 0.024, 0.194).rotateY(
            v === 1 ? 0 : 0.38,
          );
      break;
    case "Springs":
      if (!u) ring(gold, 0, -0.205, 0, 0.234, 0.218, 0.291);
      else if (u === 1) rod(ink, 0, -0.221, 0, 0.159, 0.292);
      else for (let j = 0; j < 3; j++) rod(ink, 0, -0.201 - 0.051 * j, 0, 0.276, 0.042, 0.837);
      break;
    case "Flippers":
      if (u === 0) box(c, 0, -0.823, 0.897, 0.529, 0.093, 0.332);
      else if (u === 1)
        for (const d of sides) box(c, 0.144 * d, -0.82, 0.936, 0.218, 0.091, 0.338).rotateY(0.124 * d);
      else for (let j = -1; j <= 1; j++) box(c, 0.183 * j, -0.812, 1.01, 0.132, 0.061, 0.277);
      for (let i = -1; i <= 1; i++)
        if (v === 1) ball(gold, i * 0.12, -0.752, 0.75, 0.047, 0.036, 0.044);
        else box(!v ? wood : cream, 0.128 * i, -0.76, 0.771, 0.051, 0.041, 0.236).rotateY(!v ? 0 : 0.422);
      break;
    case "Platforms":
      lace(v);
      if (!u) box(ink, 0, -0.86, 0.031, 0.62, 0.139, 0.694).rotateX(0.116);
      else if (u === 1) box(wood, 0, -0.871, -0.19, 0.607, 0.175, 0.269);
      else for (let j = -2; j <= 2; j++) box(ink, 0, -0.909, 0.112 + j * 0.164, 0.661, 0.091, 0.081);
      break;
    case "Clogs":
      if (!u) for (let j = -1; j <= 1; j++) ball(ink, j * 0.108, -0.695, 0.506, 0.038, 0.04, 0.042);
      else if (u === 1) for (let j = -1; j <= 1; j++) box(ink, 0.112 * j, -0.697, 0.492, 0.071, 0.029, 0.071);
      else star(ink, 0, -0.708, 0.528, 0.102);
      mark(second, 0.131 * s, -0.411, 0.238, 0.088);
      break;
    case "Paws":
      for (let j = -1; j <= 1; j++) {
        if (!u) ball(cream, j * 0.139, -0.697, 0.476, 0.082, 0.058, 0.081);
        else if (u === 1)
          tube(
            [
              [j * 0.141, -0.71, 0.495, 0.054],
              [j * 0.14, -0.742, 0.589, 0.033],
              [0.141 * j, -0.816, 0.612, 0.008],
            ],
            cream,
          );
        else gem("#ae79fd", j * 0.144, -0.704, 0.558, 0.05, 0.061, 0.124);
      }
  }
}
