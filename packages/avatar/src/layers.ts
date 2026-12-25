import { flex } from "./physics";
import { type Kit, cream, gold, ink, wood, silver } from "./kit";
import { tailor, surface, shade } from "./tailoring";
import { size, tint } from "./catalog";
const sides = [-1, 1];
// Each successive layer follows the same torso section at increasing ease.
export function layers(k: Kit) {
  const { root, side, a, style, low, group, item, box, rod, ball, gem, plate, hoop, mark, tube, star, fabric, ring } =
    tailor(k);
  const n = low ? 40 : 80;
  const pad = a.shirt ? (a.shirt === 9 ? 0.145 : 0.104) : 0.041;
  if (a.waist) {
    const { name, c, g } = item("waist", root);
    g.scale.set(1, 1, 1);
    g.userData.surface = "leather";
    const { first, second, u, v } = style("waist");
    const y = -0.587,
      off = pad + 0.035,
      h = (a.waist === 4 ? 0.197 : 0.14) * size(a, "waist");
    const pos = (t: number, d = 0) => surface(k, y, t, off + d);
    fabric(
      c,
      n,
      6,
      (i, j) => surface(k, y + h * (j - 0.5), Math.PI * (2 * i - 1), off + 0.017 * Math.sin(j * Math.PI)),
      "leather",
    );
    for (const s of sides)
      fabric(shade(c), n, 3, (i, j) => surface(k, y + s * h * (0.41 + j * 0.1), Math.PI * (2 * i - 1), off + 0.009));
    const [x, yy, z] = pos(0, 0.032);
    if (name === "Champion belt") {
      if (v === 0) ball(gold, x, y, z, 0.286, 0.138, 0.052);
      else mark(second, x, y, z, 0.182);
      mark(first, x, y, z + 0.056, 0.105, ink);
    } else mark(name === "Belt" ? first : name === "Pouches" ? second : second, x, y, z, 0.112);
    for (const s of sides) {
      if (name === "Tool belt" || name === "Pouches") {
        const [x, y, z] = pos(s * 0.62, 0.06);
        const pocket = group(g);
        // Keep the belt fixed. Each loaded pocket rocks on its own rivet.
        flex(pocket, {
          pivot: [x, y + 0.088, z],
          axis: "y",
          length: -0.2,
          strength: a.wear === 3 ? 0.032 : 0.105,
          rate: 14 + s,
          mode: "swing",
        });
        box(wood, x, y, z, 0.239, 0.24, 0.169).rotateY(s * 0.4);
        if (name === "Pouches") {
          if (!u) box(c, x, y + 0.038, z + 0.085, 0.224, 0.108, 0.057).rotateY(s * 0.4);
          else if (u === 1) box(c, x, y - 0.049, z + 0.08, 0.178, 0.143, 0.109).rotateY(s * 0.4);
          else box(cream, x, y, z + 0.087, 0.051, 0.229, 0.036).rotateZ(-s * 0.38);
        } else if (u === 2) {
          for (const j of sides) {
            rod("#84ddbc", x + 0.05 * j, y + 0.134, z, 0.048, 0.118);
            rod(ink, x + 0.05 * j, y + 0.211, z, 0.043, 0.037);
          }
        } else {
          rod(silver, x, y + 0.147, z, 0.034, 0.225);
          if (u === 0) box(ink, x, y + 0.255, z, 0.178, 0.091, 0.095);
          else for (const j of sides) box(silver, x + j * 0.051, y + 0.26, z, 0.061, 0.121, 0.061).rotateZ(-j * 0.49);
        }
        k.attach(g);
      } else if (name === "Studs") mark(first, ...pos(s * 0.51, 0.054), 0.095, silver);
      else if (name === "Belt") {
        for (let j = 1; j < 5; j++) {
          const [x, y, z] = pos(s * (0.168 + j * 0.19), 0.026);
          if (v === 1) ball(gold, x, y, z, 0.041, 0.041, 0.033);
          else
            box(v === 0 ? wood : cream, x, y, z, v === 0 ? 0.073 : 0.03, h * 0.96, 0.055).rotateZ(
              v === 0 ? 0 : j % 2 ? -0.56 : 0.56,
            );
        }
      }
    }
  }
  if (a.wear) {
    const { name, c, g } = item("wear", root);
    g.scale.set(1, 1, 1);
    g.userData.surface = "cloth";
    const { u, v, first, second } = style("wear");
    const y = -0.22,
      off = pad + 0.047,
      h = size(a, "wear");
    const pos = (t: number, d = 0) => surface(k, y, t, off + d);
    const [x, yy, z] = pos(0, 0.036);
    const band = (paint: string, bottom: number, top: number, depth = 0, diagonal = 0) =>
      fabric(paint, n, 6, (i, j) => {
        const t = (2 * i - 1) * Math.PI;
        return surface(
          k,
          y + h * (bottom + j * (top - bottom)) + diagonal * Math.sin(t),
          t,
          off + 0.017 * Math.sin(j * Math.PI) + depth,
        );
      });
    if (name === "Cape") {
      const pivot = group(root, 0, -0.036, -0.58 - pad);
      pivot.name = "capePanel";
      pivot.userData.surface = "cloth";
      const length = (a.tail ? 0.79 : 1.035) * h;
      const layered = !!(a.back || (a.outer && a.outer !== 5));
      flex(pivot, {
        pivot: [0, 0, 0],
        axis: "y",
        length: -length,
        strength: layered ? 0.077 : 0.25,
        wind: 0.57,
        rate: 8,
        mode: "bend",
      });
      function drape(i: number, j: number, depth = 0): [number, number, number] {
        const t = 2 * i - 1;
        const edge = [
          0.89 + 0.115 * Math.cos(t * 3),
          0.86 + 0.17 * Math.sin(Math.abs(t) * Math.PI),
          0.91 + 0.096 * Math.sin(18 * t) * Math.sin(26 * t),
        ][u];
        return [
          t * (0.59 + 0.381 * j) + j * 0.095,
          -length * (j + (edge - 1) * j ** 3),
          -0.037 -
            j * (layered ? 0.162 : 0.47) +
            (0.023 + 0.048 * j) * Math.cos(t * 13) * Math.min(1, Math.abs(t) * 4) -
            depth,
        ];
      }
      // A shaped yoke joins the flat drape to the rounded back of the collar.
      // Everything above the pivot stays fixed as the lower fabric billows.
      for (const sign of sides)
        fabric(c, n, 4, (i, j) => {
          const q = sign > 0 ? i : 1 - i;
          const [x, y, z] = drape(q, 0, sign * 0.005);
          const [cx, cy, cz] = surface(k, 0.035, Math.PI + (0.5 - q) * 1.85, off * 0.61);
          return [x + j * (cx - x), y + j * (cy + 0.036 - y), z + j * (cz + 0.58 + pad - z)];
        });
      // Both faces of the cloth, with a contrasting lining.
      fabric(c, n, 12, (i, j) => drape(i, j));
      fabric(shade(c), n, 10, (i, j) => drape(1 - i, j, -0.013));
      fabric(gold, n, 2, (i, j) => drape(i, 0.895 + 0.052 * j, 0.011));
      const seal = group(pivot, ...drape(0.5, 0.414, 0.018));
      seal.rotation.order = "YXZ";
      seal.rotation.y = Math.PI;
      seal.rotation.x = -Math.atan2(layered ? 0.162 : 0.47, length);
      if (v === 0) {
        star(gold, 0, 0, 0, 0.222, 10);
        for (let j = -1; j <= 1; j++) gem(gold, 0.115 * j, 0.299, 0, 0.068, 0.118, 0.048);
      } else if (v === 1) mark("Wings", 0, 0, 0, 0.248);
      else star(cream, 0, 0, 0, 0.269, 4);
      k.attach(g);
      const collar = (i: number, j: number, d = 0) => {
        const t = (2 * i - 1) * Math.PI;
        const drop = 0.128 * (1 - Math.cos(t));
        return surface(k, y + drop + 0.041 * (2 * j - 1), t, off * 0.61 + d + 0.013 * Math.sin(j * Math.PI));
      };
      fabric(c, n, 6, (i, j) => collar(i, j));
      fabric(gold, n, 2, (i, j) => collar(i, 0.7 + 0.17 * j, 0.009));
      const [cx, cy, cz] = collar(0.5, 0.5, 0.019);
      ball(gold, cx, cy, cz, 0.128, 0.128, 0.045);
      mark("Moonstone", cx, cy, cz + 0.038, 0.081);
      returnOuter();
      return;
    }
    if (name === "Satchel") {
      band(wood, -0.039, 0.039, 0, 0.281);
      const [tx, ty, tz] = surface(k, -0.449, -0.61, off + 0.089 + (a.waist ? 0.155 : 0));
      const bag = group(g, tx, ty, tz, h);
      bag.rotation.y = -0.422;
      flex(bag, {
        pivot: [0, 0.107, -0.04],
        axis: "y",
        length: -0.3,
        strength: a.waist ? 0.056 : 0.137,
        rate: 10,
        mode: "swing",
      });
      bag.userData.surface = "leather";
      box(c, 0, 0, 0, 0.49, 0.388, 0.206);
      if (u === 0)
        plate(wood, 0, 0.073, 0.108, 0.246, 0.124, [
          [-1, 1],
          [1, 1],
          [1, 0.18],
          [0, -1],
          [-1, 0.18],
        ]);
      if (u === 1)
        for (const s of sides) {
          box(wood, 0.128 * s, 0, 0.12, 0.067, 0.373, 0.048);
          box(gold, 0.128 * s, 0.028, 0.141, 0.098, 0.091, 0.034);
        }
      if (u === 2) {
        box(wood, 0, 0.084, 0.103, 0.521, 0.183, 0.086);
        box(gold, 0, -0.048, 0.129, 0.074, 0.164, 0.029);
      }
      mark(second, 0, -0.068, 0.163, 0.096);
    } else if (name === "Jetpack") {
      for (const s of sides) {
        const x = s * 0.512;
        // Only the U bend moves. Both couplings stay at the same X.
        const hose = group(g);
        tube(
          [
            [x, 0.28, -0.743, 0.044],
            [x + s * 0.265, 0.209, -0.756, 0.036],
            [x + s * 0.309, -0.19, -0.776, 0.036],
            [x, -0.357, -0.752, 0.044],
          ],
          ink,
        );
        flex(hose, { pivot: [x, 0, -0.75], axis: "x", length: s * 0.31, strength: 0.173, rate: 16, mode: "bend" });
        k.attach(g);
        rod(silver, x, 0, -0.649, 0.213, 1.006);
        ball(c, x, 0.49, -0.649, 0.219, 0.206, 0.221);
        if (u === 1) for (const d of sides) rod(ink, x + 0.091 * d, -0.568, -0.649, 0.081, 0.217);
        else rod(ink, x, -0.571, -0.649, 0.188, 0.181, u === 0 ? 0.6 : 1);
        if (u === 2) for (let i = 0; i < 3; i++) ring(gold, x, -0.47 - i * 0.083, -0.649, 0.19, 0.19, 0.521);
        for (let j = -1; j <= 1; j++) {
          if (!v) ball(gold, x, j * 0.233, -0.857, 0.052, 0.052, 0.052);
          else
            box(v === 1 ? ink : gold, x, 0.191 * j, -0.857, 0.275, v === 1 ? 0.044 : 0.108, 0.036).rotateZ(
              v === 1 ? 0 : 0.46,
            );
        }
      }
    } else if (name === "Scarf") {
      for (const index of [0, 1]) {
        const scarf = (i: number, j: number, d = 0) => {
          const t = (2 * i - 1) * Math.PI;
          const p = 2 * Math.PI * j;
          const rise = 0.048 * Math.sin(t + 0.41);
          return surface(
            k,
            y + h * (0.089 * Math.sin(p) - 0.124 * index) + rise,
            t,
            off * 0.751 + 0.081 * Math.cos(p) + 0.013 * index + d,
          );
        };
        fabric(c, n, low ? 10 : 20, scarf);
        if (u !== 0) fabric(cream, n, 3, (i, j) => scarf(i, 0.024 + j * 0.081, 0.008));
        if (u !== 1)
          for (let i = -6; i <= 6; i++) {
            const t = 0.5 + i * 0.029;
            fabric(u === 0 ? shade(c, 0.67) : gold, 2, low ? 7 : 17, (m, j) =>
              scarf(t + 0.004 * m, 0.736 + j * 0.48, 0.009),
            );
          }
      }
      const tail = group(root, ...surface(k, -0.259, 2.39, off * 0.81));
      ball(c, 0.024, 0, 0, 0.157, 0.153, 0.116);
      tail.name = "scarfEnds";
      flex(tail, {
        pivot: [0, 0, 0],
        axis: "x",
        length: 0.9,
        strength: a.back || a.shoulders ? 0.147 : 0.319,
        wind: 0.86,
        rate: 11,
        mode: "bend",
      });
      tail.userData.surface = "cloth";
      fabric(c, 14, 4, (i, j) => [
        0.883 * i,
        -0.279 * i + 0.1 * Math.sin(i * 4) + 0.12 * (2 * j - 1),
        -0.067 * Math.sin(i * 5),
      ]);
      fabric(c, 14, 4, (i, j) => [
        0.883 * i,
        -0.279 * i + 0.1 * Math.sin(i * 4) + 0.12 * (1 - 2 * j),
        -0.067 * Math.sin(i * 5) - 0.013,
      ]);
      if (v === 0)
        for (let j = -2; j <= 2; j++) box(cream, 0.933, -0.393 + 0.047 * j, 0.053, 0.161, 0.028, 0.026).rotateZ(-0.52);
      if (v === 1)
        for (const s of sides)
          plate(c, 0.874, -0.353 + 0.06 * s, 0.065, 0.181, 0.056, [
            [0, -1],
            [1, s * 0.99],
            [0, 1],
          ]);
      if (v === 2) for (const s of sides) ball(cream, 0.907, -0.353 + 0.093 * s, 0.066, 0.084, 0.084, 0.077);
    } else {
      band(c, -0.034, 0.046);
      if (name === "Hood") {
        const hood = group(g);
        flex(hood, {
          pivot: [0, 0.17, -0.51],
          axis: "y",
          length: 0.67,
          strength: a.head ? 0.04 : 0.118,
          wind: 0.22,
          rate: 13,
          mode: "bend",
        });
        ball(c, 0, 0.045, -0.446, 0.767, 0.668, 0.372);
        if (!u) for (let j = -4; j <= 4; j++) ball(cream, j * 0.164, 0.602 - j * j * 0.027, -0.518, 0.174, 0.16, 0.174);
        if (u === 1) rod(c, 0, 0.592, -0.597, 0.374, 0.791, 0.001);
        if (u === 2) for (const s of sides) rod(c, 0.458 * s, 0.505, -0.571, 0.216, 0.486, 0.005).rotateZ(-s * 0.315);
        k.attach(g);
        mark(second, x, y, z, 0.129);
      }
      if (name === "Bow tie" || name === "Necktie") {
        const tie = group(g);
        const bow = name === "Bow tie";
        flex(tie, {
          pivot: [x, y, z],
          axis: "y",
          length: -0.34,
          strength: bow ? 0.119 : a.waist ? 0.091 : 0.166,
          rate: bow ? 19 : 11,
          wind: 0.24,
          mode: bow ? "swing" : "bend",
        });
        if (name === "Bow tie") {
          for (const s of sides) {
            plate(
              c,
              x,
              y,
              z,
              s * 0.268,
              0.112,
              u === 2
                ? [
                    [0, 0.3],
                    [1, 1],
                    [0.72, 0.17],
                    [1, -1],
                    [0, -0.28],
                  ]
                : [
                    [0, 0.34],
                    [0.91, 1],
                    [1, -1],
                    [0, -0.34],
                  ],
            );
            if (u === 1) box(c, x + 0.083 * s, y - 0.14, z, 0.12, 0.29, 0.04).rotateZ(s * 0.27);
          }
          ball(gold, x, y, z + 0.039, 0.068, 0.085, 0.055);
        } else if (u === 1) {
          for (const s of sides) box(ink, x + s * 0.057, y - 0.169, z, 0.029, 0.329, 0.032);
          gem(gold, x, y, z, 0.103, 0.086, 0.054);
        } else
          plate(c, x, y - 0.154, z, u === 0 ? 0.083 : 0.164, 0.207, [
            [-0.65, 1],
            [0.65, 1],
            [1, -0.51],
            [0, -1],
            [-1, -0.51],
          ]);
        if (v || name === "Necktie")
          for (let j = -1; j <= 1; j++) {
            const xx = name === "Bow tie" ? x + 0.152 * (j || 1) : x,
              yy = name === "Bow tie" ? y + 0.043 * j : y - 0.145 + j * 0.083;
            if (v === 1) ball(cream, xx, yy, z + 0.043, 0.021, 0.021, 0.019);
            else if (!v || name === "Bow tie") box(cream, xx, yy, z + 0.043, 0.104, 0.019, 0.011).rotateZ(0.34);
            else gem(cream, xx, yy, z + 0.043, 0.035, 0.045, 0.011);
          }
      }
      if (name === "Chain" || name === "Medal") {
        const chain = group(g);
        flex(chain, {
          pivot: [x, y, z],
          axis: "y",
          length: -0.29,
          strength: name === "Medal" ? 0.145 : 0.094,
          rate: 13,
          mode: "bend",
        });
        for (let j = -4; j <= 4; j++) {
          const [x, y, z] = pos(j * 0.134, 0.044);
          const yy = y - 0.166 + 0.009 * j * j;
          if (name === "Medal") {
            if (v === 2) ball(gold, x, yy, z, 0.053, 0.082, 0.04).rotateZ(0.55 * Math.sign(j));
            else
              box(v === 0 ? [cream, c, "#ed5349"][Math.abs(j) % 3] : c, x, yy, z, 0.107, 0.063, 0.039).rotateZ(
                v === 1 ? 0.48 * Math.sign(j) : 0.096 * j,
              );
          } else if (u === 2) ball(cream, x, yy, z, 0.054, 0.054, 0.054);
          else hoop(c, x, yy, z, 0.073, u === 0 ? 0.067 : 0.042).rotateY(u === 0 && j % 2 ? 0.684 : 0);
        }
        mark(name === "Medal" ? (u === 0 ? "Gauge" : first) : second, x, y - 0.215, z + 0.038, 0.12);
      }
      if (name === "Bandana") {
        const bib = group(g);
        flex(bib, { pivot: [x, y, z], axis: "y", length: -0.25, strength: 0.138, rate: 13, wind: 0.45, mode: "bend" });
        plate(c, x, y - 0.074, z, 0.37, 0.176, [
          [-1, 0.5],
          [1, 0.5],
          [0, -1],
        ]);
        if (!u) mark("Skull", x, y - 0.102, z + 0.048, 0.087, cream);
        else
          for (let i = -1; i <= 1; i++)
            if (u === 1) hoop(cream, x + i * 0.104, y - 0.069, z + 0.049, 0.041);
            else box(cream, x + i * 0.082, y - 0.065, z + 0.05, 0.053, 0.05, 0.026);
        k.attach(g);
        if (!v)
          for (const s of sides) {
            const tip = group(g);
            box(c, side + 0.129, y + s * 0.042, -0.05, 0.37, 0.079, 0.08).rotateZ(s * 0.356);
            flex(tip, {
              pivot: [side, y, -0.05],
              axis: "x",
              length: 0.31,
              strength: 0.242,
              rate: 13 + s,
              wind: 0.65,
              mode: "bend",
            });
          }
        else if (v === 1) {
          const knot = group(g, 0, y, -z);
          knot.rotation.y = Math.PI;
          mark("Bow", 0, 0, 0, 0.175);
        } else hoop(gold, x, y, z + 0.014, 0.097);
      }
      if (name === "Ruff" || name === "Collar") {
        for (let i = -6; i <= 6; i++) {
          const p = pos(i * 0.178, 0.018);
          if (name === "Ruff") {
            if (!u) box(c, ...p, 0.102, 0.189, 0.132).rotateY(i * 0.211);
            else if (u === 1) hoop(c, ...p, 0.084);
            else ball(c, ...p, 0.082, 0.139, 0.064).rotateZ(0.102 * i);
          } else if (u === 2) gem(silver, ...p, 0.057, 0.134, 0.059);
          else if (!u) ball(c, ...p, 0.112, 0.085, 0.069);
          else
            plate(c, ...p, 0.067, 0.129, [
              [-1, 0.32],
              [1, 0.32],
              [0, -1],
            ]);
        }
        mark(second, x, y, z + 0.098, 0.117);
      }
    }
  }
  returnOuter();
  function returnOuter() {
    if (!a.outer) return;
    const { g, c, name } = item("outer", root);
    g.scale.set(1, 1, 1);
    g.userData.surface = "cloth";
    const { first, second, u, v } = style("outer");
    for (const s of sides) {
      if (name === "Fur stole") {
        const tufts = group(g);
        flex(tufts, {
          pivot: [0, -0.129, 0],
          axis: "y",
          length: -0.23,
          strength: 0.153,
          rate: 15 + s,
          wind: 0.28,
          mode: "bend",
        });
        for (let i = 0; i < 7; i++) {
          const p = surface(k, -0.117, s * (0.431 + i * 0.215), pad + 0.054);
          ball(u === 1 && i % 2 ? wood : u === 2 && i % 3 === 1 ? ink : c, ...p, 0.139, 0.147, 0.138);
          if (u === 2) box(ink, p[0], p[1] - 0.061, p[2] + 0.102, 0.057, 0.219, 0.07).rotateZ(-0.536 * s);
          if (!u) gem(cream, p[0], p[1] - 0.125, p[2], 0.093, 0.127, 0.086);
        }
        mark(second, ...surface(k, -0.154, s * 0.427, pad + 0.192), 0.089);
        continue;
      }
      const h = (name === "Duster" ? 1.034 : 0.81) * size(a, "outer");
      // Split the hem into two panels and bind all trim to the same deformation.
      const panel = group(g);
      const stacked = a.wear === 2;
      const constrained = stacked || !!a.back;
      const ease = name === "Duster" ? 0.155 : name === "Cloak" ? 0.201 : 0.225;
      flex(panel, {
        pivot: [s * 0.45, -0.074, -0.7],
        axis: "y",
        length: -h,
        strength: constrained ? 0.067 : ease,
        rate: (name === "Duster" ? 9 : 11) + s * 0.49,
        wind: 0.49,
        mode: "bend",
      });
      if (stacked) panel.position.z = -0.168;
      const point = (i: number, j: number, d: number): [number, number, number] => {
        const x = (0.066 + i * 0.738) * (1 + j * 0.196);
        return [
          s * x,
          0.019 - j * h * (1 + j * j * [0.093 * Math.sin(5 * i), 0.124 * Math.cos(i * 7), 0.072 * Math.sin(29 * i)][u]),
          -0.61 - pad - j * 0.174 + 0.044 * Math.sin(i * 13) - d,
        ];
      };
      fabric(c, 24, 8, (i, j) => point(s > 0 ? i : 1 - i, j, 0));
      fabric(c, 24, 8, (i, j) => point(s < 0 ? i : 1 - i, j, -0.017));
      fabric(cream, 24, 2, (i, j) => point(s > 0 ? i : 1 - i, 0.883 + j * 0.046, 0.009));
      k.attach(g);
      tube(
        [
          [s * 0.58, -0.027, -0.681 + panel.position.z, 0.146],
          [s * (side + 0.011), -0.114, -0.298, 0.139],
          [s * side, -0.103, 0.131, 0.102],
          [s * 0.544, -0.119, 0.522, 0.109],
        ],
        c,
      );
      k.attach(panel);
      if (name === "Wingsuit")
        plate(c, s * 0.649, -0.171, -0.339, 0.711 * s, 0.581, [
          [0, 0],
          [1, -0.29],
          [0.81, -0.423],
          u === 1 ? [0.75, -0.872] : [0.591, -0.683],
          [0, -1],
        ]);
      if (name === "Duster") {
        if (!v)
          plate(wood, s * 0.383, -0.173, -0.803, 0.37, 0.146, [
            [-1, 1],
            [1, 1],
            [1, 0],
            [0, -1],
            [-1, 0],
          ]);
        else box(wood, s * 0.327, -0.485, -0.864, 0.83, 0.113, 0.079).rotateZ(v === 2 ? s * 0.59 : 0);
      } else {
        k.attach(g);
        mark(second, ...surface(k, -0.119, s * 0.892, pad + 0.088), 0.122);
      }
    }
  }
}
