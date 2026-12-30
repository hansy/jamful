import { flex } from "./physics";
import { tools, ink, cream, gold, wood, silver, leaf, type Kit } from "./kit";
import type { Group } from "three";
import { proportion, tint, size, options } from "./catalog";
const signs = [-1, 1];

import { tailor, shade } from "./tailoring";
import { layers } from "./layers";
import { tailoredShirt } from "./shirts";
import { bootDetail, armDetail } from "./outfit-limbs";
export function clothing(k: Kit) {
  const {
    a,
    group,
    side,
    root,
    ball,
    box,
    rod,
    ring,
    gem,
    star,
    hoop,
    tube,
    item,
    plate,
    mark,
    style,
    attach,
  } = tailor(k);
  if (a.shirt) tailoredShirt(k);
  layers(k);
  const depth =
    (a.outer && a.outer !== 5 ? 0.172 : 0) +
    (a.wear === 2 ? 0.169 : a.wear === 4 ? 0.327 : a.wear === 5 ? 0.119 : 0) +
    (a.hair === 6 ? 0.19 : 0);
  if (a.back) {
    const { g, name, c } = item("back", root, 0, -0.023, -0.687 - depth);
    const { u, v, first, second } = style("back");
    g.userData.surface = [2, 3, 8, 9, 12, 15, 19, 20].includes(a.back)
      ? "cloth"
      : [1, 4, 10, 11, 17].includes(a.back)
        ? "leather"
        : "metal";
    group(root, 0, -0.086, -0.538);
    const mechanical = [5, 7, 13, 14, 16, 19].includes(a.back);
    const mount = mechanical ? ink : wood;
    box(mount, 0, 0, -depth * 0.5 - 0.131, 0.593, 0.363, 0.392 + depth);
    const rails = [4, 9, 13, 14, 16, 19].includes(a.back);
    if (rails) for (const s of signs) box(mount, 0, s * 0.117, -depth - 0.335, 1.34, 0.091, 0.227);
    if ([2, 3, 11, 15, 17].includes(a.back)) {
      box(mount, 0, 0, -depth - 0.364, 0.581, 0.326, 0.225);
      for (const s of signs) box(gold, s * 0.183, 0, -depth - 0.489, 0.079, 0.351, 0.047);
      ball(gold, 0, 0, -depth - 0.48, 0.09, 0.09, 0.051);
    }
    for (const s of signs)
      tube(
        [
          [s * 0.261, 0.112, -depth - 0.23, 0.057],
          [s * side, 0.337, 0.229, 0.044],
          [s * (side + 0.039), 0.112, 0.536, 0.056],
          [s * 0.45, -0.25, 0.211, 0.045],
          [s * 0.312, -0.234, -depth - 0.213, 0.04],
        ],
        wood,
      );
    attach(g);
    const arrows: Group[] = [];
    const satellites: Group[] = [];
    const rear = (x: number, y: number, z: number) => {
      const patch = group(g, x, y, z);
      patch.rotation.y = Math.PI;
    };
    const cargo = (type: number, y = 0.564) => {
      if (!type) {
        rod(cream, 0, y, -0.286, 0.19, 1.31).rotateZ(1.571);
        for (const s of signs) rod(wood, s * 0.373, y, -0.286, 0.199, 0.09).rotateZ(1.571);
        ring(wood, 0.664, y, -0.286, 0.103, 0.103, 0.182).rotateZ(1.57);
      } else if (type === 1) {
        rod(wood, 0.558, 0.16, -0.311, 0.132, 1.21);
        rod(gold, 0.558, 0.71, -0.311, 0.151, 0.149);
        rod(cream, 0.558, 0.827, -0.311, 0.1, 0.119);
      } else {
        rod(wood, 0.567, 0.094, -0.205, 0.048, 1.357).rotateZ(-0.22);
        plate(silver, 0.709, 0.597, -0.205, 0.257, 0.184, [
          [-0.76, 0.41],
          [0.72, 1],
          [1, -1],
          [-0.67, -0.47],
        ]);
      }
    };
    const shell = (i: number, x: number, y: number, z: number) => {
      for (let j = -1; j <= 1; j++) {
        if (i === 0) ball(gold, x + j * 0.117, y, z, 0.037, 0.037, 0.031);
        else if (i === 1) box(ink, x, y + j * 0.079, z, 0.244, 0.032, 0.047);
        else box(gold, x + j * 0.102, y, z, 0.051, 0.211, 0.037).rotateZ(-0.39);
      }
    };
    const nozzle = (i: number, x: number, y: number, z: number) => {
      if (i === 1) for (const s of signs) rod(ink, x + s * 0.112, y, z, 0.094, 0.179);
      else if (i === 0) rod(silver, x, y, z, 0.221, 0.232, 0.633);
      else for (let j = 0; j < 3; j++) ring(gold, x, y - j * 0.088, z, 0.228, 0.228, 0.363);
    };

    const pack = () => box(c, 0, 0, -0.14, 1.076, 1.062, 0.557);
    switch (name) {
      case "Pack":
      case "Bookbag":
        flex(g, { pivot: [0, 0.218, 0], strength: name === "Pack" ? 0.053 : 0.081, rate: 12, mode: "swing" });
        pack();
        box(wood, 0, name === "Pack" ? -0.16 : 0.191, -0.43, 0.844, 0.34, 0.18);
        for (const s of signs) {
          box(shade(c), s * 0.391, 0, -0.416, 0.089, 1.007, 0.111);
          box(gold, s * 0.391, 0.044, -0.487, 0.122, 0.125, 0.041);
        }
        if (name === "Pack") cargo(u);
        else {
          for (let i = -1; i <= 1; i++) {
            const x = 0.168 * i;
            if (u === 0)
              box([cream, wood, leaf][i + 1], x, 0.561, -0.188, 0.145, 0.288, 0.293).rotateZ(-0.13 * i);
            else if (u === 1) {
              box(gold, x, 0.564, -0.199, 0.094, 0.421, 0.066);
              for (let j = 0; j < 4; j++) box(ink, x + 0.027, 0.551 + j * 0.052, -0.235, 0.046, 0.018, 0.021);
            } else {
              rod(wood, x, 0.597, -0.22, 0.034, 0.363);
              rod(cream, x, 0.806, -0.22, 0.079, 0.153, 0.182);
            }
          }
        }
        rear(0, name === "Pack" ? -0.151 : 0.191, -0.532);
        mark(second, 0, 0, 0, 0.156);
        break;
      case "Angel wings":
      case "Bat wings":
      case "Butterfly":
        for (const s of signs) {
          const wing = group(root, s * 0.262, 0, -0.806 - depth, size(a, "back"));
          wing.name = "wing";
          wing.userData.surface = "cloth";
          const membrane = (pts: [number, number][], paint: string, d = 0) =>
            plate(paint, 0, 0, d, 0.98 * s, 0.98, pts, 0.072);
          if (name === "Butterfly") {
            for (const d of signs) {
              const w = group(wing, 0.364 * s, 0.071, -0.067);
              flex(w, {
                pivot: [0, 0, 0],
                axis: "y",
                length: d * 0.936,
                strength: 0.119,
                wind: 0.61,
                rate: d > 0 ? 17 : 13,
                mode: "bend",
              });
              w.rotation.z = -s * d * (0.74 + 0.145 * u);
              const h = d === -1 ? 0.624 : 0.951;
              plate(c, 0, 0, 0, s * 0.383, h * d, [
                [-0.432, 0],
                [-0.76, 0.59],
                [-0.67, 0.86],
                [-0.32, 1],
                [0.68, 1],
                [1, 0.76],
                [0.87, 0.487],
                [0.38, 0.08],
                [0.063, 0],
              ]);
              for (const sign of signs) {
                if (v === 0) {
                  ball(ink, 0, h * d * 0.729, 0.033 * sign, 0.191, 0.232, 0.056);
                  ball(gold, 0, h * d * 0.729, 0.089 * sign, 0.09, 0.112, 0.038);
                }
                if (v === 1)
                  for (let i = -1; i <= 1; i++)
                    box(cream, i * 0.111, h * d * 0.58, 0.042 * sign, 0.032, 0.618, 0.026).rotateZ(
                      -d * i * 0.345,
                    );
                if (v === 2) {
                  hoop(gold, 0, h * d * 0.743, 0.052 * sign, 0.129);
                  star(cream, 0, h * d * 0.43, 0.044 * sign, 0.073);
                }
              }
              if (u === 1 && d === -1)
                tube(
                  [
                    [0.071, -0.41, 0, 0.119],
                    [0, -0.851, -0.051, 0.062],
                    [-0.116, -1.104, 0, 0.007],
                  ],
                  c,
                );
              if (u === 2)
                for (let j = -1; j <= 1; j++) ball(cream, 0.154 * j, h * d * 0.981, 0, 0.083, 0.096, 0.062);
            }
          } else if (name === "Angel wings") {
            for (let j = 0; j < 5; j++) {
              const w = group(wing, s * (0.039 + j * 0.017), -0.129 - j * 0.091, -0.027 * j);
              w.rotation.z = -s * (0.74 + j * 0.17 + u * 0.061);
              const h = 1.404 - j * 0.126;
              flex(w, {
                pivot: [0, 0, 0],
                axis: "y",
                length: h,
                strength: 0.081,
                wind: 0.28,
                rate: 11 + j * 1.28,
                mode: "bend",
              });
              plate(c, 0, 0, 0, 0.192 * s, h, [
                [0, 0],
                [-0.876, 0.26],
                [-1, 0.66],
                u === 1 ? [-0.334, 0.62] : [-0.754, 0.814],
                [u === 2 ? -0.772 : 0.037, 1],
                [0.83, 0.732],
                [0.84, 0.39],
                [0.259, 0],
              ]);
              for (const d of signs) {
                if (!v)
                  plate(gold, 0, h * 0.79, d * 0.039, 0.124 * s, h * 0.192, [
                    [-1, 0],
                    [u === 2 ? -1.16 : 0.048, 1],
                    [1, 0],
                    [0, 0.26],
                  ]);
                else if (v === 1)
                  for (const n of [-1, 0, 1])
                    ball(cream, n * 0.057, h * (0.74 + n * 0.046), d * 0.054, 0.043, 0.057, 0.037);
                else gem(gold, 0, h * 0.769, d * 0.052, 0.056, 0.114, 0.044);
              }
              tube(
                [
                  [0, 0.02, 0.036, 0.022],
                  [0, h * 0.481, 0.066, 0.016],
                  [u === 2 ? -0.11 * s : 0, h * 0.947, 0.048, 0.003],
                ],
                shade(c),
              );
            }
          } else {
            flex(wing, {
              pivot: [0, 0, 0],
              axis: "x",
              length: 1.4 * s,
              strength: 0.105,
              wind: 0.37,
              rate: 12,
              mode: "bend",
            });
            membrane(
              [
                [0, 0.128],
                [0.52, 0.712],
                [1.23, 0.871],
                [1.377, 0.333],
                [1.42, -0.109],
                [1.025, 0.083],
                [0.92, u === 0 ? -0.303 : -0.471],
                [0.642, u === 1 ? 0.04 : -0.197],
                [0.494, u === 2 ? -0.619 : -0.368],
                [0.263, -0.202],
                [0, -0.155],
              ],
              c,
            );
            for (let i = 0; i < 3; i++) {
              const x = [0.482, 0.902, 1.421][i] * s,
                y = [u === 2 ? -0.604 : -0.366, u === 0 ? -0.303 : -0.471, -0.11][i];
              tube(
                [
                  [0.711 * s, 0.727, 0.02, 0.036],
                  [0.335 * s + x * 0.5, 0.325, 0.02, 0.034],
                  [x, y, 0.019, 0.011],
                ],
                shade(c),
              );
            }
            tube(
              [
                [0, 0, 0, 0.087],
                [0.435 * s, 0.607, 0, 0.068],
                [1.231 * s, 0.876, 0, 0.045],
                [1.421 * s, -0.108, 0, 0.017],
              ],
              shade(c),
            );
            mark(second, 1.193 * s, 0.847, 0.047, 0.117);
          }
        }
        break;
      case "Quiver":
        rod(c, 0.46, -0.016, -0.071, 0.221, 1.266).rotateZ(-0.463);
        for (let j = -1; j <= 1; j++) {
          const arrow = group(g);
          arrows.push(arrow);
          flex(arrow, {
            pivot: [0.683 + 0.109 * j, 0.528, -0.071],
            strength: 0.067,
            rate: 18 + j * 2,
            mode: "swing",
          });
          rod(wood, 0.764 + j * 0.109, 0.692, -0.071, 0.024, 0.629).rotateZ(-0.463);
          gem(cream, 0.9 + j * 0.109, 0.953, -0.078, 0.069, 0.167, 0.037).rotateZ(-0.463);
        }
        attach(g);
        break;
      case "Rocket":
        rod(c, 0, 0.039, -0.256, 0.348, 1.397);
        rod("#ff5639", 0, 0.946, -0.256, 0.351, 0.449, 0.026);
        gem(gold, 0, -0.771, -0.256, 0.219, 0.496, 0.224);
        break;
      case "Shell":
        ball(c, 0, 0, -0.145, 0.813, 0.848, 0.439);
        for (let i = -1; i <= 1; i++) gem(cream, 0, 0.394 * i, -0.537, 0.311, 0.229, 0.101);
        break;
      case "Propeller":
        ball(c, 0, 0, -0.19, 0.264, 0.271, 0.277);
        group(g).name = "backRotor";
        for (let j = 0; j < [2, 3, 7][u]; j++)
          plate(c, 0, 0, -0.394, 0.185, 0.903, [
            [0, 0],
            [-0.5, 0.178],
            [-0.85, 0.817],
            [-0.46, 1],
            [0.83, 0.97],
            [1, 0.672],
            [0.238, 0.14],
          ]).rotateZ((j * 2 * Math.PI) / [2, 3, 7][u]);
        break;
      case "Tent":
      case "Bedroll":
        flex(g, { pivot: [0, 0.182, 0], strength: 0.046, rate: 10, mode: "swing" });
        pack();
        if (name === "Tent") {
          cargo(v);
          if (!u)
            plate(c, 0, 0.551, -0.502, 0.511, 0.621, [
              [-1, 0],
              [0, 1],
              [1, 0],
            ]);
          else if (u === 1) rod(c, 0, 0.829, -0.476, 0.438, 0.834, 0.014);
          else ball(c, 0, 0.521, -0.265, 0.517, 0.491, 0.311);
        } else cargo(0);
        break;
      case "Banner": {
        rod(wood, 0.612, 0.476, -0.292, 0.037, 2.227);
        // Subdivide along the fly so the motif and the notched edge bend with the cloth.
        const banner = group(g, 0.612, 1.223, -0.292);
        flex(banner, {
          pivot: [0, 0, 0],
          axis: "x",
          length: 0.81,
          strength: 0.269,
          wind: 0.97,
          rate: 10,
          mode: "bend",
        });
        const fabric = tailor(k).fabric;
        for (const d of signs) {
          fabric(c, 20, 12, (i, j) => {
            const v = d < 0 ? 1 - j : j;
            const notch =
              u === 1
                ? 0.39 * Math.max(0, 1 - Math.abs(2 * v - 1) * 2)
                : u === 2
                  ? 0.17 * Math.max(0, 1 - 4 * Math.abs(v - 0.75))
                  : 0;
            const x = i * (1 - notch);
            return [
              0.81 * x,
              0.33 * (2 * v - 1) - (u === 0 ? 0.061 : 0) * (1 - v) * Math.sin(Math.PI * x),
              d * 0.008 + 0.033 * x * Math.sin((x - 0.5) * 7),
            ];
          });
          const badge = group(banner, 0.405, 0, d * 0.009);
          badge.rotation.y = (d < 0 ? Math.PI : 0) - 0.14;
          mark(second, 0, 0, 0, 0.144);
          attach(banner);
        }
        break;
      }
      case "Treasure":
        box(c, 0, 0, -0.251, 1.231, 0.82, 0.663);
        box(gold, 0, 0.085, -0.252, 1.244, 0.111, 0.69);
        break;
      case "Bow rig":
        hoop(c, 0, 0, -0.241, 1.176, 0.358, 0.406).rotateZ(-0.745);
        break;
      case "Jet fins":
        for (const s of signs) {
          plate(c, s * 0.59, -0.06, -0.275, 0.406 * s, 0.913, [
            [-0.48, -0.65],
            [0.84, 1],
            [1, 0.52],
            u === 2 ? [0.49, 0.143] : [0.91, 0.23],
            [0.779, -0.758],
            u === 1 ? [0.367, -0.251] : [0.26, -0.602],
          ]);
          shell(v, 0.716 * s, -0.133, -0.304);
        }
        break;
      case "Battery":
      case "Tank":
        for (const s of signs) {
          rod(c, s * 0.464, 0, -0.147, 0.269, 1.228);
          rod(silver, s * 0.464, 0.67, -0.147, 0.135, 0.157);
          for (const h of [-0.5, 0.501]) ring(silver, s * 0.464, h, -0.147, 0.269, 0.269, 0.426);
          if (name === "Tank") ball(c, s * 0.464, -0.598, -0.147, 0.269, 0.232, 0.269);
        }
        break;
      case "Satellites":
        for (const s of signs) {
          const dish = group(g);
          satellites.push(dish);
          flex(dish, { pivot: [s * 0.327, -0.208, -0.094], strength: 0.101, rate: 9 + s, mode: "swing" });
          rod(silver, s * 0.699, 0.255, -0.094, 0.035, 1.596).rotateZ(-s * 0.629);
          ball(c, s * 1.176, 0.884, -0.098, 0.208, 0.211, 0.207);
        }
        break;
      case "Sword rack":
        for (const s of u === 1 ? signs : [1]) {
          const blade = group(g, 0, 0, -0.263 + s * 0.064);
          flex(blade, { pivot: [0, 0, -0.02], strength: 0.041, rate: 15 + s, mode: "swing" });
          blade.rotation.z = -s * (u === 2 ? 1.06 : 0.75);
          plate(c, 0, 0, 0, u === 0 ? 0.169 : 0.095, 1.265, [
            [-1, 0.55],
            [u === 2 ? 0 : -1, -0.617],
            [u === 2 ? 1.64 : 0, -1],
            [1, -0.617],
            [1, 0.55],
          ]);
          box(gold, 0, 0.689, -0.022, 0.554, 0.085, 0.113);
          rod(wood, 0, 0.903, 0, 0.056, 0.47);
          mark(second, 0, 1.157, -0.071, 0.092);
        }
        break;
      case "Parachute":
        flex(g, {
          pivot: [0, 0, -0.241],
          axis: "y",
          length: 1.985,
          strength: a.head ? 0.072 : 0.134,
          rate: 6,
          wind: 0.72,
          mode: "bend",
        });
        ball(c, 0, 1.974, -0.25, 1.298, u === 1 ? 0.16 : 0.324, 0.861);
        for (const s of signs) rod(cream, s * 0.826, 0.971, -0.241, 0.017, 1.989).rotateZ(-s * 0.354);
        break;
    }
    const binding = (type: number, x: number, y: number, z: number) => {
      for (let i = -2; i <= 2; i++) {
        if (!type) box(wood, x, y + i * 0.109, z, 0.479, 0.068, 0.049);
        else if (type === 1)
          hoop(silver, x, y + i * 0.099, z, 0.072, 0.081, 0.084).rotateY(i % 2 ? 0.514 : 0);
        else box(cream, x, y + i * 0.077, z, 0.361, 0.031, 0.049).rotateZ(i % 2 ? 0.58 : -0.58);
      }
    };
    switch (name) {
      case "Quiver":
        binding(v, 0.451, 0, -0.287);
        for (const s of [-1, 0, 1]) {
          attach(arrows[s + 1]);
          if (!u) box(c, 0.829 + 0.114 * s, 0.816, -0.089, 0.064, 0.218, 0.041).rotateZ(-0.898);
          else if (u === 1)
            for (const d of signs)
              gem(gold, 0.886 + 0.114 * s + 0.052 * d, 0.95, -0.123, 0.032, 0.116, 0.042);
          else box(ink, 0.91 + 0.114 * s, 0.988, -0.085, 0.084, 0.11, 0.077);
        }
        break;
      case "Rocket":
        nozzle(u, 0, -0.652, -0.281);
        for (const d of signs)
          plate(silver, 0.307 * d, -0.435, -0.293, 0.36 * d, 0.341, [
            [0, 1],
            [1, -0.62],
            [1, -1],
            v === 1 ? [0, -0.156] : v === 2 ? [0.44, -0.16] : [0, -0.97],
          ]);
        break;
      case "Shell":
        rear(0, 0, -0.57);
        if (!u)
          for (let j = 0; j < 6; j++) {
            const t = j * 1.047;
            star(c, 0.417 * Math.sin(t), 0.417 * Math.cos(t), -0.041, 0.214, 6);
          }
        else if (u === 1) for (const i of [1, 2, 3]) hoop(cream, 0, 0, -0.013 * i * i, 0.185 * i);
        else
          for (const d of signs)
            for (let j = -1; j <= 1; j++) gem(c, d * 0.341, j * 0.338, -0.067, 0.166, 0.191, 0.267);
        for (let j = 0; j < 16; j++) {
          const t = (j * Math.PI) / 8,
            x = 0.745 * Math.sin(t),
            y = 0.776 * Math.cos(t);
          if (!v) ball(gold, x, y, -0.329, 0.067, 0.069, 0.074);
          else if (v === 1) gem(silver, x, y, -0.329, 0.123, 0.151, 0.133);
          else ball(cream, x, y, -0.329, 0.136, 0.131, 0.164);
        }
        break;
      case "Propeller":
        rear(0, 0, -0.461);
        if (!v) rod(gold, 0, 0, 0, 0.161, 0.297, 0.043).rotateX(1.57);
        else mark(second, 0, 0, 0, 0.203);
        break;
      case "Treasure":
        rear(0, 0, -0.615);
        if (u === 0) {
          ball(ink, 0, 0.082, 0, 0.072, 0.072, 0.044);
          box(ink, 0, 0.011, 0, 0.066, 0.115, 0.049);
        } else mark(first, 0, 0, 0, 0.152);
        if (v === 2)
          for (let j = -5; j <= 5; j++) hoop(silver, 0.099 * j, -0.156 + 0.011 * j * j, 0.006, 0.064);
        else
          for (const d of signs)
            box(!v ? silver : wood, d * (v ? 0.128 : 0.392), 0, 0, 0.094, v ? 1.038 : 0.826, 0.066).rotateZ(
              v ? d * 0.914 : 0,
            );
        break;
      case "Bow rig":
        rear(0, 0, -0.27);
        if (u === 0)
          for (const s of signs)
            tube(
              [
                [0.784 * s, 0.642 * s, 0, 0.055],
                [0.959 * s, 0.751 * s, 0, 0.053],
                [1.13 * s, 0.611 * s, 0, 0.021],
              ],
              wood,
            );
        else if (u === 2) for (const s of signs) hoop(ink, 0.822 * s, 0.768 * s, 0, 0.164);
        else
          tube(
            [
              [-0.75, -0.72, 0, 0.051],
              [-0.33, 0.33, 0, 0.038],
              [0.75, 0.72, 0, 0.051],
            ],
            wood,
          );
        for (const i of v === 1 ? signs : [0]) {
          rod(wood, 0.097 * i, 0, 0.066, 0.022, 1.994).rotateZ(0.524);
          gem(v === 2 ? "#ff792e" : cream, -0.5 + 0.097 * i, 0.869, 0.066, 0.089, 0.189, 0.061).rotateZ(
            0.524,
          );
          if (v === 2)
            for (const d of signs)
              gem(gold, -0.466 + d * 0.077, 0.815 + d * 0.073, 0.092, 0.052, 0.145, 0.058).rotateZ(0.901 * d);
        }
        break;
      case "Bedroll":
        binding(u, 0, 0.337, -0.455);
        rear(0, -0.183, -0.429);
        mark(second, 0, 0, 0, 0.166);
        break;
      case "Battery":
      case "Tank":
        for (const s of signs) {
          attach(g);
          box(shade(c), s * 0.457, -0.29, -0.39, 0.379, 0.315, 0.106);
          shell(u, s * 0.457, -0.29, -0.445);
          const patch = group(g, s * 0.467, 0.231, -0.416);
          patch.rotation.y = Math.PI;
          if (second === "Hose") {
            flex(patch, {
              pivot: [0, 0, 0],
              axis: "x",
              length: s * 0.36,
              strength: 0.129,
              rate: 17,
              mode: "bend",
            });
            tube(
              [
                [0, 0, 0, 0.066],
                [0.317 * s, 0.21, 0.09, 0.056],
                [0.36 * s, -0.415, 0.012, 0.053],
                [0, -0.639, 0, 0.06],
              ],
              ink,
            );
          } else if (second === "Cells")
            for (let j = -1; j <= 1; j++) box(leaf, 0, j * 0.095, 0, 0.201, 0.061, 0.047);
          else mark(second, 0, 0, 0, 0.157);
        }
        break;
      case "Satellites":
        for (const s of signs) {
          attach(satellites[s < 0 ? 0 : 1]);
          if (!u) rod(cream, s * 1.18, 0.894, -0.061, 0.303, 0.151, 0.298).rotateX(1.57);
          else if (u === 2) hoop(silver, s * 1.18, 0.887, -0.067, 0.301);
          if (!v) ball(gold, s * 1.18, 1.123, -0.083, 0.096, 0.096, 0.096);
          else if (v === 1)
            for (const d of signs) rod(gold, s * 1.18 + d * 0.114, 1.166, -0.057, 0.03, 0.413);
          else box(ink, s * 1.18, 1.104, -0.038, 0.48, 0.228, 0.094);
        }
        break;
      case "Parachute":
        for (let i = 0; i < 14; i++) {
          attach(g);
          const t = (i * Math.PI) / 7;
          if (u === 2) ball(c, 1.147 * Math.sin(t), 1.867, -0.25 + 0.751 * Math.cos(t), 0.281, 0.14, 0.159);
          if (v === 1) {
            const jewel = group(g, 1.31 * Math.sin(t), 1.977, -0.25 + 0.883 * Math.cos(t));
            jewel.rotation.y = t;
            star(gold, 0, 0, 0, u === 1 ? 0.106 : 0.174);
          } else
            tailor(k).fabric(v === 0 ? cream : gold, 4, 12, (q, j) => {
              const theta = t + (q - 0.5) * (v === 0 ? 0.172 : 0.22 * (1 - j)),
                h = (j - 0.42) * Math.PI;
              return [
                1.316 * Math.cos(h) * Math.sin(theta),
                1.974 + (u === 1 ? 0.172 : 0.339) * Math.sin(h),
                -0.25 + 0.872 * Math.cos(h) * Math.cos(theta),
              ];
            });
        }
    }
  }
  if (a.tail) {
    const { c, g, name } = item("tail", root, 0.304, -0.48, -0.386);
    const { u, v, first, second } = style("tail");
    g.userData.surface = name === "Fox" || name === "Cat" ? "hair" : "leather";
    // Route the tail around layered backs, keeping the loose end away from the hem.
    const crowded = !!(a.back || a.outer || a.wear === 2 || a.wear === 4);
    const strength = [0, 0.201, 0.213, 0.107, 0.231, 0.259, 0.279][a.tail];
    flex(g, {
      pivot: [0, 0, 0],
      axis: "x",
      length: 1.27,
      strength: strength * (crowded ? 0.58 : 1),
      rate: [0, 9, 14, 8, 11, 13, 6][a.tail],
      wind: name === "Ghost" ? 0.89 : 0.29,
      mode: "bend",
    });
    const p: number[][] = [
      [0, 0, 0, 0.116],
      [0.471, -0.241, -0.452, 0.085],
      [0.984, -0.135, -0.561, 0.078],
      [1.176, 0.352, -0.652, 0.067],
    ];
    if (name === "Cat" && u === 1)
      p.push([1.025, 0.58, -0.644, 0.068], [0.838, 0.469, -0.643, 0.066], [0.947, 0.311, -0.63, 0.046]);
    else if (name === "Cat" && u === 2) p.push([1.365, 0.562, -0.674, 0.053], [1.457, 0.403, -0.622, 0.038]);
    else if (name === "Cat") p.push([1.071, 0.543, -0.621, 0.053]);
    if (name === "Fox") p[2][3] = 0.207;
    if (name === "Dino") {
      p[0][3] = 0.263;
      p[1][3] = 0.185;
      p[3][3] = 0.02;
    }
    if (crowded) {
      p[1][2] = -0.134;
      p[2][2] = -0.273;
    }
    tube(p, c);
    // What follows goes on the tip: parts are added to the latest group.
    group(g, 1.176, 0.352, -0.652);
    if (name === "Cat") mark(second, -0.012, -0.071, 0.059, 0.092);
    if (name === "Devil") {
      if (u !== 1) mark(u === 0 ? "Shield" : "Heart", 0, 0.05, 0, 0.181, c);
      else for (const s of [-1, 0, 1]) rod(c, 0.097 * s, 0.09, 0, 0.061, 0.296, 0.02);
    }
    if (name === "Dino")
      for (let i = 0; i < 3; i++) {
        mark(first, -0.706 + 0.222 * i, -0.463 + 0.054 * i, 0.016, 0.083);
        if (!v) box(cream, -0.701 + 0.224 * i, -0.555 + 0.048 * i, 0.117, 0.033, 0.174, 0.053);
        else if (v === 1) gem(cream, -0.701 + 0.224 * i, -0.555 + 0.048 * i, 0.113, 0.081, 0.079, 0.046);
        else ball(cream, -0.701 + 0.224 * i, -0.555 + 0.048 * i, 0.11, 0.054, 0.053, 0.044);
      }
    if (name === "Fox") {
      if (u === 1)
        tube(
          [
            [-0.673, -0.542, 0.114, 0.064],
            [-0.341, -0.379, 0.241, 0.166],
            [-0.334, -0.056, 0.292, 0.018],
          ],
          c,
        );
      if (u === 2)
        tube(
          [
            [0, 0, 0, 0.084],
            [0.185, 0.186, 0, 0.081],
            [0.295, 0.011, 0, 0.063],
            [0.197, -0.021, 0, 0.016],
          ],
          c,
        );
      if (v === 2) mark("Flame", 0, 0.037, 0, 0.186);
      else
        for (let i = 0; i < (v === 1 ? 3 : 1); i++)
          ball(
            cream,
            -0.054 * i,
            -0.112 * i,
            0,
            0.085 + 0.031 * i,
            v === 0 ? 0.127 : 0.036,
            0.102 + 0.029 * i,
          ).rotateZ(-0.312);
    }
    if (name === "Cable") {
      if (!u) rod(gold, 0, 0.106, 0, 0.045, 0.218);
      else if (u === 1) box(silver, 0, 0.072, 0, 0.163, 0.19, 0.122);
      else for (const d of signs) box(ink, 0.053 * d, 0.056, 0, 0.057, 0.211, 0.073).rotateZ(-d * 0.339);
    }
    if (name === "Cable" || name === "Devil")
      for (let i = 0; i < 3; i++) {
        if (!v) ring(cream, -0.036 * i, -0.072 * i, 0, 0.098, 0.103, 0.28);
        else if (v === 1) rod(ink, -0.051 * i, -0.097 * i, 0, 0.098, 0.079);
        else gem(gold, -0.045 * i, -0.097 * i, 0.064, 0.058, 0.053, 0.076);
      }
    if (name === "Ghost") {
      if (u === 0) mark("Flame", 0, 0.057, 0, 0.192);
      else if (u === 1)
        tube(
          [
            [0, 0, 0, 0.122],
            [0.089, 0.122, 0, 0.08],
            [0.032, 0.219, 0, 0.018],
          ],
          cream,
        );
      else box(gold, 0, 0.119, 0, 0.207, 0.251, 0.189);
      for (let j = 0; j < 3; j++)
        if (v === 1) hoop(cream, -0.036 * j, -0.089 * j, 0, 0.068);
        else if (!v) box(cream, -0.042 * j, -0.083 * j, 0, 0.153, 0.098, 0.056);
        else ball(cream, -0.048 * j, -0.083 * j, 0, 0.094, 0.078, 0.09);
    }
  }
}
export function limbGear(k: Kit, arm: Group, leg: Group, s: number) {
  const { ball, box, rod, ring, gem, group, a } = tools(k);
  armDetail(k, arm, s);
  if (a.limbs)
    for (const target of [arm, leg]) {
      const isArm = target === arm,
        g = group(target, isArm ? 0.234 * s : 0, isArm ? -0.059 : -0.214, 0);
      g.rotation.z = isArm ? s * 1.284 : 0;
      if (a.limbs === 1) {
        g.name = "coil";
        for (let i = -2; i <= 2; i++) ring(silver, 0, i * 0.061, 0, 0.124, 0.124, 0.136);
      }
      if (a.limbs === 2) {
        rod(silver, 0, 0, 0, 0.139, 0.301);
        ball(ink, 0, 0, 0.123, 0.064, 0.061, 0.046);
      }
      if (a.limbs === 3) rod(gold, 0, 0, 0, 0.157, 0.25, 0.807);
      if (a.limbs === 4) gem("#39e9f7", 0, 0, 0, 0.184, 0.284, 0.191);
      if (a.limbs === 5) {
        for (let i = -1; i <= 1; i++) {
          const sprig = group(g);
          ball(leaf, i * 0.115, 0, 0.036, 0.102, 0.184, 0.09).rotateZ(-i * 0.727);
          flex(sprig, {
            pivot: [i * 0.043, -0.097, 0.036],
            axis: "y",
            length: 0.245,
            strength: 0.22,
            rate: 15 + i,
            wind: 0.36,
            mode: "swing",
          });
        }
      }
    }
  const c = tint(a, "feet"),
    name = options.feet[a.feet];
  const boot = group(leg);
  boot.name = "feet";
  // Soles stay planted. Move each trim and its backing in the same frame.
  if (name === "Flippers")
    flex(boot, {
      pivot: [0, -0.82, 0.462],
      axis: "z",
      length: 0.69,
      strength: 0.084,
      rate: 16,
      mode: "bend",
    });
  if (name === "Slippers")
    flex(boot, {
      pivot: [0, -0.632, 0.369],
      axis: "y",
      length: 0.312,
      strength: 0.227,
      rate: 14,
      mode: "bend",
    });
  if (name === "Winged")
    flex(boot, {
      pivot: [0.261 * s, -0.47, 0],
      axis: "x",
      length: s * 0.309,
      strength: 0.239,
      rate: 17,
      wind: 0.47,
      mode: "bend",
    });
  switch (name) {
    case "Skates":
      for (const j of signs) ball(ink, s * 0.262, -0.889, 0.088 + j * 0.242, 0.104, 0.11, 0.126);
      break;
    case "Sandals":
      for (let i = 0; i < 3; i++) box(cream, 0, -0.651 - i * 0.047, 0.42 + i * 0.046, 0.461, 0.038, 0.051);
      break;
    case "Slippers":
      for (const j of signs) ball(cream, j * 0.083, -0.523, 0.353, 0.071, 0.206, 0.069).rotateZ(-j * 0.27);
      break;
    case "Greaves":
      box(silver, 0, -0.493, 0.234, 0.371, 0.482, 0.104);
      gem(gold, 0, -0.377, 0.301, 0.105, 0.186, 0.043);
      break;
    case "Winged":
      for (let j = 0; j < 3; j++)
        ball(cream, 0.317 * s, -0.437 - j * 0.058, -0.087, 0.073, 0.243 - j * 0.029, 0.089).rotateZ(
          -s * (0.568 + j * 0.23),
        );
      break;
    case "Cleats":
      for (let j = -1; j <= 1; j++) gem(cream, j * 0.107, -0.722, 0.501, 0.043, 0.085, 0.088);
      break;
    case "Cowboy":
      rod(c, 0, -0.339, 0, 0.257, 0.356, 1.126);
      gem(gold, 0, -0.342, 0.276, 0.11, 0.138, 0.019);
      break;
    case "Snow boots":
      for (let j = 0; j < 8; j++)
        ball(cream, 0.253 * Math.sin(j * 0.785), -0.364, 0.253 * Math.cos(j * 0.785), 0.115, 0.101, 0.107);
      break;
    case "Ski boots":
      box(c, 0, -0.894, 0.123, 0.466, 0.094, 1.482);
      break;
    case "Springs":
      for (let j = 0; j < 4; j++) ring(silver, 0, -0.244 - j * 0.076, 0, 0.263, 0.256, 0.17);
      break;
    case "Flippers":
      ball(c, 0, -0.827, 0.583, 0.316, 0.076, 0.457);
      break;
    case "Platforms":
      box(c, 0, -0.791, 0.077, 0.629, 0.253, 0.862);
      break;
    case "Clogs":
      for (let j = -1; j <= 1; j++) ball(ink, 0.104 * j, -0.642, 0.398, 0.036, 0.049, 0.059);
      break;
    case "Paws":
      for (let j = -1; j <= 1; j++) ball(cream, j * 0.141, -0.712, 0.419, 0.107, 0.139, 0.149);
      break;
  }
  bootDetail(k, s);
  leg.scale.x = leg.scale.z = size(a, "feet") * proportion(a, "footSize");
}
