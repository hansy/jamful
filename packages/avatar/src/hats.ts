import { flex } from "./physics";
import * as T from "three";
import { tools, ink, cream, gold, wood, silver, leaf, type Kit } from "./kit";
import { variant } from "./variants";
import { options } from "./catalog";
import { loft, brim } from "./surfaces";

const signs = [-1, 1];
const red = "#b43a47",
  teal = "#2fada1";
export function hats(k: Kit) {
  const {
    a,
    low,
    hat,
    root,
    side,
    top,
    item,
    part,
    ball,
    box,
    star,
    gem,
    rod,
    ring,
    hoop,
    tube,
    attach,
    shape,
    group,
  } = tools(k);
  if (a.head) {
    const { g, c, name } = item("head", hat);
    const u = variant(a, "head", 0),
      v = variant(a, "head", 1);
    function bend(node: T.Object3D, y: number, length: number, strength: number, rate = 11, wind = 0.35) {
      flex(node, { mode: "bend", pivot: [0, y, 0], length, strength, rate, wind });
    }
    const dark = "#" + new T.Color(c).multiplyScalar(0.42).getHexString();
    const edge = [gold, cream, teal][v];
    const shell = (rows: number[][], color = c, power = 1) =>
      part(
        shape("shell" + JSON.stringify([rows, power]), () => loft(rows, low ? 22 : 56, power)),
        color,
        0,
        0,
        0,
        1,
        1,
        1,
      );
    function dome(w = 0.677, h = 0.39, d = 0.589, color = c) {
      shell(
        [
          [-0.04, 0.015, 0.015, 0],
          [-0.04, w * 0.93, d * 0.93, 0],
          [0, w, d, 0],
          [h * 0.31, w * 0.973, d * 0.985, 0],
          [h * 0.64, w * 0.838, d * 0.864, 0],
          [h * 0.87, w * 0.57, d * 0.59, 0],
          [h, 0.16, 0.166, 0],
          [h + 0.006, 0.001, 0.001, 0],
        ],
        color,
      );
    }
    function cord(color: string, y: number, w: number, d: number, thick = 0.025) {
      return part(
        shape("cord" + thick, () => new T.TorusGeometry(1, thick, low ? 5 : 9, low ? 24 : 64)),
        color,
        0,
        y,
        0,
        w,
        d,
        0.78,
      ).rotateX(1.571);
    }
    const band = (color: string, w = 0.63, d = 0.556, y = 0.072) => {
      const b = rod(color, 0, y, 0, w, 0.118, 0.965);
      b.scale.z = d;
      cord(gold, y + 0.059, w * 0.97, d * 0.97, 0.015);
    };
    const trim = (w: number, d: number, y: number, color = cream, count = 13) => {
      for (let i = 0; i < count; i++) {
        const t = (i / (count - 1) - 0.5) * 2.48;
        box(color, w * Math.sin(t), y, d * Math.cos(t), 0.064, 0.016, 0.019)
          .rotateY(t)
          .rotateZ(0.14);
      }
    };
    const wings = (w = 0.63, y = 0.1, z = 0.16) => {
      for (const s of signs)
        for (let j = 0; j < 3; j++)
          tube(
            [
              [w * s, y - 0.09, z, 0.048],
              [(w + 0.13) * s, y + 0.14 - 0.082 * j, z, 0.081],
              [(w + 0.29 + j * 0.027) * s, y + 0.48 - 0.14 * j, z - 0.077, 0.003],
            ],
            j === 1 ? gold : cream,
          );
    };
    const feather = (x: number, y: number, z: number, color = cream) => {
      bend(group(g), y, 0.44, 0.32, 9, 0.82);
      for (const s of signs)
        tube(
          [
            [x, y, z, 0.013],
            [x + 0.115 + s * 0.047, y + 0.185, z, 0.063],
            [x + 0.235 + s * 0.041, y + 0.353, z - 0.036, 0.043],
            [x + 0.377, y + 0.441, z - 0.086, 0.001],
          ],
          color,
        );
      tube(
        [
          [x, y - 0.07, z + 0.019, 0.018],
          [x + 0.122, y + 0.163, z + 0.06, 0.014],
          [x + 0.28, y + 0.365, z, 0.004],
        ],
        gold,
      );
      attach(g);
    };
    const badge = (x: number, y: number, z: number, mark = v, r = 0.132) => {
      ball(ink, x, y, z, r * 1.17, r * 1.17, 0.044);
      hoop(gold, x, y, z + 0.034, r);
      if (!mark) star(cream, x, y, z + 0.066, r * 0.88);
      if (mark === 1) gem(teal, x, y, z + 0.071, r * 0.57, r * 0.96, 0.053);
      if (mark === 2)
        for (const s of signs)
          box(gold, x + s * r * 0.28, y, z + 0.065, r * 0.33, r * 1.33, 0.028).rotateZ(s * 0.53);
    };
    const bow = (x: number, y: number, z: number) => {
      for (const s of signs) {
        ball(red, x + s * 0.102, y, z, 0.14, 0.083, 0.044).rotateZ(0.34 * s);
        box(red, x + s * 0.064, y - 0.103, z, 0.066, 0.24, 0.031).rotateZ(0.37 * s);
      }
      gem(gold, x, y, z + 0.058, 0.052);
    };
    const brimmed = (w: number, curve = 0.15) => {
      const brimGroup = group(g);
      flex(brimGroup, {
        mode: "bend",
        pivot: [0.59, 0, 0],
        axis: "x",
        length: w - 0.59,
        strength: name === "Straw" ? 0.14 : 0.065,
        rate: 15,
        wind: 0.6,
        radial: true,
      });
      for (const edge of [false, true])
        part(
          shape("millinery" + edge + curve, () => {
            const geo = brim(low, edge),
              p = geo.attributes.position;
            for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + (curve - 0.16) * p.getX(i) ** 2);
            geo.computeVertexNormals();
            return geo;
          }),
          edge ? gold : c,
          0,
          0,
          0,
          w,
          1,
          w,
        );
      attach(g);
    };
    const bill = (color = c) => {
      const p = ball(color, 0, 0.008, 0.513, 0.575, 0.062, 0.492);
      p.rotation.x = 0.097;
      tube(
        [
          [-0.51, -0.019, 0.696, 0.019],
          [-0.33, -0.025, 0.919, 0.013],
          [0, -0.032, 1.003, 0.014],
          [0.33, -0.025, 0.919, 0.013],
          [0.51, -0.019, 0.696, 0.019],
        ],
        cream,
      );
    };
    const dots = (w = 0.69, d = 0.6, y = 0.05) => {
      for (let i = -4; i <= 4; i++) {
        const t = i * 0.353;
        ball(gold, w * Math.sin(t), y, d * Math.cos(t), 0.036, 0.038, 0.031);
      }
    };
    const aerial = (x: number, y: number, z: number, kind: number) => {
      rod(ink, x, y + 0.155, z, 0.027, 0.359);
      if (kind === 0) ball(red, x, y + 0.34, z, 0.085, 0.085, 0.085);
      if (kind === 1) star(gold, x, y + 0.34, z, 0.111);
      if (kind === 2) {
        hoop(silver, x, y + 0.345, z, 0.143);
        ball(teal, x, y + 0.34, z, 0.066, 0.066, 0.061);
      }
    };
    const goggles = (z: number) => {
      if (v === 1) {
        for (const s of signs) {
          ball(ink, 0.247 * s, 0.073, z, 0.232, 0.195, 0.102);
          hoop(gold, 0.247 * s, 0.073, z + 0.055, 0.22, 0.19);
          ball(teal, s * 0.247 - 0.058, 0.132, z + 0.094, 0.072, 0.037, 0.014);
        }
      } else {
        const visor = box(ink, 0, 0.033, z, 1.12, 0.233, 0.179);
        visor.userData.surface = "glass";
        if (v === 2) {
          hoop(silver, 0, 0.048, z + 0.111, 0.161);
          ball(red, 0, 0.05, z + 0.115, 0.105, 0.105, 0.062);
        } else box("#7cebf9", 0, 0.036, z + 0.094, 0.866, 0.043, 0.017);
      }
    };
    const horns = (kind: number) => {
      for (const s of signs)
        tube(
          kind === 1
            ? [
                [s * 0.54, 0.155, 0, 0.152],
                [s * 0.86, 0.31, 0, 0.162],
                [s * 0.921, 0.014, 0.051, 0.119],
                [s * 0.729, -0.043, 0.163, 0.067],
                [s * 0.739, 0.138, 0.221, 0.003],
              ]
            : [
                [s * 0.519, 0.139, 0, 0.154],
                [s * 0.706, 0.226, 0, 0.131],
                [s * (kind ? 0.705 : 0.876), 0.428, 0.006, 0.076],
                [s * (kind ? 0.559 : 0.937), 0.69, 0.076, 0.002],
              ],
          cream,
        );
    };
    const checkers = (w: number, d: number, y: number) => {
      for (let i = -4; i <= 4; i++)
        for (let j = 0; j < 2; j++) {
          const t = i * 0.124;
          box(
            (i + j) % 2 ? ink : cream,
            w * Math.sin(t),
            y + j * 0.065,
            d * Math.cos(t),
            0.082,
            0.065,
            0.028,
          ).rotateY(t);
        }
    };
    const laurel = () => {
      for (const s of signs)
        for (let j = 0; j < 5; j++) {
          const t = s * (0.29 + j * 0.249);
          ball(gold, 0.644 * Math.sin(t), 0.138 + j * 0.032, 0.61 * Math.cos(t), 0.057, 0.169, 0.043)
            .rotateY(t)
            .rotateZ(-s * 0.72);
        }
    };
    const flower = (x: number, y: number, z: number, j = 0) => {
      for (let i = 0; i < 5; i++) {
        const t = i * 1.2566;
        ball(
          j === 1 ? red : j === 2 ? teal : cream,
          x + 0.089 * Math.sin(t),
          y + 0.089 * Math.cos(t),
          z,
          0.06,
          0.08,
          0.046,
        ).rotateZ(-t);
      }
      ball(gold, x, y, z + 0.049, 0.063, 0.061, 0.033);
    };
    const skull = (z: number) => {
      ball(cream, 0, 0.201, z, 0.142, 0.123, 0.049);
      box(cream, 0, 0.107, z, 0.138, 0.09, 0.059);
      for (const s of signs) ball(ink, s * 0.053, 0.212, z + 0.045, 0.033, 0.043, 0.014);
    };
    g.userData.surface = [2, 4, 8, 12, 15, 16, 19, 20, 26, 28, 30, 40].includes(a.head)
      ? "metal"
      : [9, 11, 25].includes(a.head)
        ? "leather"
        : "cloth";
    switch (name) {
      case "Wizard": {
        brimmed(1.035);
        const curve = [
          [
            [-0.22, 0.656, 0, 0.318],
            [-0.496, 0.714, 0, 0.205],
            [-0.744, 0.542, 0, 0.118],
            [-0.863, 0.252, 0, 0.003],
          ],
          [
            [0.073, 0.641, 0, 0.326],
            [0.032, 0.908, 0, 0.178],
            [-0.121, 1.084, 0, 0.093],
            [-0.248, 1.227, 0, 0.002],
          ],
          [
            [0.156, 0.631, 0, 0.345],
            [0.526, 0.685, 0, 0.219],
            [0.769, 0.416, 0, 0.127],
            [0.817, 0.079, 0, 0.003],
          ],
        ][u];
        const cone = group(g);
        if (u === 1) bend(cone, 0.22, 1, 0.3, 8, 0.5);
        else
          flex(cone, {
            mode: "bend",
            axis: "x",
            pivot: [u ? 0.39 : -0.39, 0, 0],
            length: u ? 0.43 : -0.48,
            strength: u ? 0.27 : 0.48,
            rate: u ? 7 : 9,
            wind: 0.65,
          });
        const hood = tube(
          [[0, -0.04, 0, 0.69], [0, 0.167, 0, 0.603], [u === 0 ? -0.046 : 0.018, 0.386, 0, 0.484], ...curve],
          c,
        );

        const [x, y] = curve[3];
        ball(gold, x, y, 0, 0.063, 0.066, 0.068);
        attach(g);
        band(wood, 0.675, 0.673, 0.108);
        if (v === 0) {
          attach(cone);
          hood.updateWorldMatrix(true, false);
          for (const [x, y, r] of [
            [-0.204, 0.333, 0.109],
            [0.129, 0.315, 0.072],
            [u === 0 ? -0.276 : 0.124, 0.549, 0.069],
          ]) {
            const ray = new T.Raycaster(g.localToWorld(new T.Vector3(x, y, 1.43)), new T.Vector3(0, 0, -1));
            const hit = ray.intersectObject(hood)[0];
            if (hit) {
              const p = g.worldToLocal(hit.point);
              const stud = star(gold, p.x, p.y, p.z - 0.006, r, 4);
              if (hit.face) stud.quaternion.setFromUnitVectors(new T.Vector3(0, 0, 1), hit.face.normal);
            }
          }
          attach(g);
          if (!low) trim(0.673, 0.672, 0.108);
        } else if (v === 1) {
          hoop(gold, 0, 0.312, 0.521, 0.157);
          ball(gold, -0.054, 0.31, 0.521, 0.099, 0.148, 0.037);
          for (const s of signs) {
            bend(group(g), 0.1, -0.24, 0.25, 13);
            tube(
              [
                [s * 0.52, 0.119, 0.383, 0.017],
                [s * 0.713, 0.068, 0.586, 0.017],
                [s * 0.733, -0.121, 0.594, 0.017],
              ],
              gold,
            );
            rod(gold, s * 0.733, -0.139, 0.594, 0.076, 0.118, 0.36);
            attach(g);
          }
        } else
          for (const s of signs) {
            rod(gold, s * 0.34, 0.135, 0.602, 0.064, 0.12);
            ball(s === 1 ? teal : red, s * 0.34, 0.018, 0.61, 0.101, 0.122, 0.083);
          }
        break;
      }
      case "Knight": {
        dome(0.761, 0.45, 0.698, silver);
        band(ink, 0.779, 0.728);
        const mask = box("#8794ae", 0, 0.12, 0.636, 0.91, 0.252, 0.22);
        mask.userData.surface = "metal";
        if (u === 1) wings(0.647, 0.096, 0.374);
        for (let i = -2; i <= 2; i++)
          box(ink, i * 0.142, 0.125, 0.748, 0.058, 0.166, 0.033).rotateZ(-0.152 * i);
        if (u === 2) for (const j of [-1, 1]) box(silver, 0, 0.124 + j * 0.051, 0.772, 0.77, 0.031, 0.039);
        for (const s of signs) ball(gold, s * 0.472, 0.139, 0.584, 0.071, 0.071, 0.055);
        if (!v) {
          rod(gold, 0, 0.47, 0, 0.114, 0.142);
          flex(group(g), {
            mode: "bend",
            axis: "x",
            pivot: [0.05, 0, 0],
            length: 0.75,
            strength: 0.29,
            rate: 10,
            wind: 0.72,
          });
          for (let i = -1; i <= 1; i++)
            tube(
              [
                [0, 0.491, 0, 0.079],
                [0.177, 0.727, 0.081 * i, 0.127],
                [0.534, 0.709, 0.061 * i, 0.108],
                [0.808, 0.445 + i * 0.085, 0.081 * i, 0.003],
              ],
              c,
            );
          attach(g);
        } else if (v === 1) {
          for (let j = 0; j < 5; j++)
            gem(c, 0, 0.501 - j * j * 0.014, 0.42 - j * 0.215, 0.119, 0.376, 0.184).rotateX(-0.62);
        } else {
          horns(0);
          cord(c, 0.327, 0.518, 0.476, 0.082);
        }
        break;
      }
      case "Ranger":
        if (u === 0) {
          shell([
            [-0.036, 0.022, 0.022, 0],
            [0.012, 0.643, 0.561, 0],
            [0.13, 0.603, 0.527, 0],
            [0.251, 0.498, 0.42, 0],
            [0.327, 0.351, 0.315, 0],
            [0.374, 0.051, 0.039, 0],
          ]);
          tube(
            [
              [-0.198, 0.228, 0, 0.148],
              [-0.405, 0.283, 0, 0.133],
              [-0.631, 0.292, 0, 0.089],
              [-0.826, 0.229, 0, 0.004],
            ],
            c,
          );
          brimmed(0.825, 0.185);
        } else {
          dome(0.711, u === 1 ? 0.531 : 0.35, 0.606);
          if (u === 1) for (const s of signs) ball(c, s * 0.608, -0.14, 0, 0.167, 0.384, 0.392);
          else bill();
        }
        band(wood, 0.67, 0.604, 0.115);
        if (!v) feather(0.285, 0.143, 0.47, gold);
        else if (v === 1) laurel();
        else gem(gold, 0.207, 0.158, 0.549, 0.115, 0.233, 0.051);
        break;
      case "Pilot":
      case "Phones": {
        const pilot = name === "Pilot";
        if (pilot) {
          dome(0.745, 0.405, 0.651, u ? c : silver);
          goggles(0.615);
          if (u === 1) wings(0.68, 0.034, 0.121);
          if (u === 2)
            for (const s of signs)
              box(cream, 0, 0.318, 0.433, s === 1 ? 0.264 : 0.078, s === 1 ? 0.078 : 0.264, 0.154).rotateX(
                -0.49,
              );
        } else {
          tube(
            [
              [-side, 0.26 - top, 0, 0.061],
              [-side, 0.034, 0, 0.067],
              [-side * 0.69, 0.285, 0, 0.069],
              [0, 0.364, 0, 0.085],
              [side * 0.69, 0.285, 0, 0.069],
              [side, 0.034, 0, 0.067],
              [side, 0.26 - top, 0, 0.061],
            ],
            ink,
          );
          if (u === 1)
            for (const s of signs) {
              rod(c, s * 0.41, 0.393, 0, 0.21, 0.362, 0.032).rotateZ(-s * 0.49);
              gem(cream, s * 0.413, 0.389, 0.112, 0.083, 0.104, 0.029);
            }
          if (u === 2) aerial(side, 0.055, 0, 2);
        }
        for (const s of signs) {
          const px = (s * (side + 0.068) - hat.position.x) / (hat.scale.x * g.scale.x),
            py = (0.19 - hat.position.y) / g.scale.y;
          // Connect the ear cushions to the crown even on a tapered head.
          // The bridge uses unit geometry so continuous sizes stay out of the cache.
          const startX = pilot ? s * 0.657 : s * side;
          const dx = px - startX,
            dy = py + 0.11;
          const strut = box(
            pilot ? silver : ink,
            startX + dx / 2,
            0.04 + dy / 2,
            0,
            0.113,
            Math.hypot(dx, dy) + 0.088,
            0.165,
          );
          strut.name = "earpadLink";
          strut.rotation.z = -Math.atan2(dx, dy);
          ball(ink, px, py, 0, 0.205, 0.327, 0.291).name = "earpad";
          const cup = rod(c, px + s * 0.142, py, 0, 0.254, 0.112, 0.934).rotateZ(-s * 1.571);
          cup.userData.surface = "metal";
          const fx = px + s * 0.204;
          if (v === 1)
            for (let j = -2; j <= 2; j++)
              box(cream, fx, py, j * 0.054, 0.036, 0.246 - 0.063 * Math.abs(j), 0.031);
          else if (v === 2) star(gold, fx, py, 0, 0.179, 4).rotateY(s * 1.571);
          else {
            hoop(ink, fx, py, 0, 0.166).rotateY(s * 1.571);
            ball(cream, fx, py, 0, 0.035, 0.074, 0.074);
          }
        }
        break;
      }
      case "Cap":
      case "Propeller": {
        dome();
        if (name === "Cap") {
          if (u === 1) g.rotation.y = Math.PI;
          if (u === 2)
            for (const s of signs)
              for (let j = 0; j < 4; j++)
                ball(cream, s * 0.587, 0.117 + 0.056 * (j % 2), 0.19 - j * 0.092, 0.057, 0.026, 0.028);
          bill();
          if (v === 0) star(cream, 0, 0.166, 0.559, 0.127);
          if (v === 1) for (const s of signs) gem(cream, s * 0.075, 0.138, 0.552, 0.117, 0.153, 0.04);
          if (v === 2) checkers(0.639, 0.597, 0.115);
          ball(gold, 0, 0.414, 0, 0.061, 0.043, 0.061);
        } else {
          if (v === 1) goggles(0.526);
          if (v === 2) checkers(0.661, 0.594, 0.087);
          rod(ink, 0, 0.493, 0, 0.038, 0.247);
          const rotor = group(g, 0, 0.61, 0);
          rotor.name = "rotor";
          for (let j = 0; j < 2 + variant(a, "head", 0); j++) {
            const blade = group(rotor);
            blade.rotation.y = (j * Math.PI * 2) / (2 + variant(a, "head", 0));
            ball(j % 2 ? cream : gold, 0.358, 0, 0, 0.368, 0.04, 0.113).rotateX(0.197);
          }
          attach(rotor);
          ball(red, 0, 0.052, 0, 0.091, 0.086, 0.092);
        }
        break;
      }
      case "Beanie":
        bend(g, 0.16, 0.43, 0.31, 10);
        dome(0.656, 0.442, 0.579);
        if (u === 1)
          tube(
            [
              [0, 0.243, 0, 0.421],
              [0.084, 0.433, 0, 0.305],
              [0.391, 0.425, 0, 0.195],
              [0.52, 0.267, 0, 0.031],
            ],
            c,
          );
        else
          for (const s of u === 2 ? signs : [0])
            ball(cream, s * 0.348, 0.507 - 0.058 * Math.abs(s), 0, 0.163, 0.162, 0.172);
        band(v === 2 ? wood : dark, 0.692, 0.611);
        if (v === 1) star(cream, 0, 0.131, 0.622, 0.145, 6);
        if (v === 2) box(cream, 0.164, 0.092, 0.592, 0.197, 0.129, 0.03);
        for (let i = -4; i <= 4; i++) {
          const t = i * 0.263;
          tube(
            [
              [0.663 * Math.sin(t), 0.12, 0.573 * Math.cos(t), 0.023],
              [0.52 * Math.sin(t), 0.306, 0.47 * Math.cos(t), 0.022],
              [0.214 * Math.sin(t), 0.414, 0.206 * Math.cos(t), 0.012],
            ],
            c,
          );
        }
        break;
      case "Orbit":
        dome(0.593, 0.24, 0.522, dark);
        for (const s of u === 1 ? signs : [1])
          cord(c, 0.312, 0.847, 0.682, 0.044).rotateY(u === 2 ? 0.605 : 0.196 * s);
        if (v === 0) ball(c, 0.806, 0.151, 0, 0.153, 0.153, 0.153);
        else if (v === 1) {
          box(silver, 0.771, 0.164, 0, 0.177, 0.177, 0.211);
          for (const s of signs) box(c, 0.771, 0.153 + s * 0.208, 0, 0.209, 0.186, 0.077);
        } else {
          star(c, 0.756, 0.172, 0, 0.19);
          tube(
            [
              [0.674, 0.194, 0, 0.061],
              [0.437, 0.342, 0, 0.04],
              [0.208, 0.355, 0, 0.004],
            ],
            cream,
          );
        }
        break;
      case "Cowboy": {
        brimmed(1.013, [0.263, 0.068, 0.386][u]);
        const w = u === 1 ? 0.582 : 0.545;
        shell(
          [
            [-0.01, 0.632, 0.548, 0],
            [0.105, 0.607, 0.53, 0],
            [0.364, w, 0.467, 0],
            [0.45, w - 0.031, 0.422, 0],
            [0.481, w - 0.101, 0.366, 0],
            [0.421, 0.213, 0.307, 0],
            [0.375, 0.001, 0.001, 0],
          ],
          c,
          u === 2 ? 0.64 : 0.91,
        );
        band(u === 2 ? ink : wood, 0.631, 0.55, 0.143);
        if (!v) {
          star(gold, 0, 0.184, 0.553, 0.167, 6);
          ball(wood, 0, 0.186, 0.594, 0.052, 0.052, 0.017);
        }
        if (v === 1)
          for (const s of signs) {
            box(cream, 0.122 * s, 0.22, 0.557, 0.19, 0.264, 0.031).rotateZ(-s * 0.261);
            gem(red, 0.123 * s, 0.222, 0.58, 0.053, 0.078, 0.025);
          }
        if (v === 2)
          for (let i = -3; i <= 3; i++) {
            const t = i * 0.161;
            rod(gold, 0.622 * Math.sin(t), 0.15, 0.551 * Math.cos(t), 0.042, 0.177, 0.851);
          }
        break;
      }
      case "Straw":
        if (u === 2) rod(c, 0, 0.204, 0, 1.012, 0.528, 0.031);
        else {
          brimmed(1.041, -0.042);
          dome();
          if (u === 1)
            for (let i = -7; i <= 7; i++) {
              const t = i * 0.19;
              box(c, 1.043 * Math.sin(t), -0.097, 0.912 * Math.cos(t), 0.122, 0.046, 0.194)
                .rotateY(t)
                .rotateX(0.33);
            }
        }
        band(red, u === 2 ? 0.831 : 0.652, u === 2 ? 0.83 : 0.579);
        if (v === 1) for (const s of signs) flower(s * 0.277, 0.123, u === 2 ? 0.753 : 0.519);
        if (v === 2)
          for (let i = -1; i <= 1; i++)
            ball(i ? red : gold, i * 0.15, 0.134, u === 2 ? 0.8 : 0.564, 0.102, 0.126, 0.11);
        break;
      case "Pirate":
        bend(g, 0.21, 0.35, 0.09);
        dome(0.627, 0.375, 0.422);
        if (u === 2) band(red, 0.569, 0.422);
        for (let j = 0; j < (u === 0 ? 3 : 2); j++) {
          const t = j * (u ? Math.PI : 2.094);
          const panel = group(g);
          panel.rotation.y = t;
          const w = u === 1 ? 0.946 : 0.764;
          shell(
            [
              [-0.035, w * 0.77, 0.059, 0.41],
              [0.163, w, 0.094, 0.424],
              [0.301, w * 0.937, 0.069, 0.433],
              [0.32, w * 0.879, 0.055, 0.444],
            ],
            u === 2 ? wood : c,
            0.54,
          );
          tube(
            [
              [-w * 0.984, 0.2, 0.43, 0.029],
              [-w * 0.9, 0.31, 0.443, 0.028],
              [0, u === 1 ? 0.558 : 0.337, 0.449, 0.025],
              [w * 0.9, 0.31, 0.443, 0.028],
              [w * 0.984, 0.2, 0.43, 0.029],
            ],
            gold,
          );
          if (u === 1) ball(c, 0, 0.261, 0.432, 0.769, 0.279, 0.085);
        }
        attach(g);
        if (!v) skull(0.532);
        if (v === 1)
          for (const s of signs) {
            box(cream, 0, 0.198, 0.539, 0.049, 0.393, 0.039).rotateZ(s * 0.79);
            box(gold, -s * 0.095, 0.088, 0.565, 0.143, 0.031, 0.034).rotateZ(s * 0.79);
          }
        if (v === 2) {
          ball(teal, 0, 0.214, 0.532, 0.122, 0.123, 0.059);
          for (let i = -2; i <= 2; i++)
            tube(
              [
                [i * 0.036, 0.192, 0.544, 0.034],
                [i * 0.052, 0.09, 0.566, 0.028],
                [i * 0.091, 0.044, 0.538, 0.002],
              ],
              teal,
            );
        }
        break;
      case "Crown":
      case "Tiara": {
        const small = name === "Tiara";
        band(c, 0.636, 0.595, 0.06);
        const n = small ? 9 : 11;
        for (let i = 0; i < n; i++) {
          const t = (i * Math.PI * 2) / n,
            x = 0.565 * Math.sin(t),
            z = 0.531 * Math.cos(t),
            h = small ? 0.195 + 0.15 * Math.cos(t) : 0.287 + 0.053 * Math.cos(3 * t);
          if (u === 0) rod(c, x, 0.091 + h * 0.5, z, 0.154, h, 0.024);
          if (u === 1) {
            if (small) hoop(c, x, 0.125 + h * 0.41, z, 0.109, h * 0.51).rotateY(t);
            else gem(c, x, h * 0.46 + 0.106, z, 0.118, h * 0.731, 0.121);
          }
          if (u === 2)
            tube(
              [
                [x, 0.089, z, 0.119],
                [x * 1.136, 0.14 + h * 0.361, z * 1.136, 0.069],
                [x * 1.286, h + 0.12, z * 1.286, 0.003],
              ],
              c,
            );
          if (u !== 2) ball(v === 1 ? cream : gold, x, 0.103 + h, z, 0.041, 0.044, 0.041);
        }
        if (v === 2)
          for (let j = -1; j <= 1; j++)
            gem(small ? cream : leaf, j * 0.228, 0.161, 0.602 - 0.034 * Math.abs(j), 0.104, 0.139, 0.063);
        else if (v === 1) dots(0.616, 0.601, 0.077);
        else gem(small ? gold : red, 0, 0.131, 0.62, 0.11, 0.159, 0.066);
        break;
      }
      case "Top hat":
      case "Fez": {
        const fez = name === "Fez";
        const w = fez ? 0.421 : 0.552,
          h = fez ? 0.482 : 0.678;
        if (!fez) brimmed(0.827, 0.073);
        const cap = group(g);
        if (!fez && u === 2) cap.rotation.z = -0.246;
        const r = fez ? w * 0.833 : u === 1 ? w * 1.28 : w;
        shell([
          [0, w, w, 0],
          [0.142, w * 0.956, w * 0.956, 0],
          [0.36, w * 0.935, w * 0.935, 0],
          [h - 0.032, r, r, 0],
          [h, r, r, 0],
          [h, 0.001, 0.001, 0],
        ]);
        band(fez ? dark : red, w, w, 0.118);
        if (fez) {
          for (const s of u === 1 ? signs : [1]) {
            bend(group(cap), 0.41, -0.26, 0.24, 9);
            tube(
              [
                [0, h, 0, 0.027],
                [0.35 * s, 0.48, 0.049, 0.029],
                [0.434 * s, 0.374, 0.08, 0.024],
                [0.491 * s, 0.154, 0.119, 0.057],
              ],
              ink,
            );
            if (u === 2)
              for (let j = 0; j < 4; j++)
                ball(gold, 0.426 + j * 0.013, 0.346 - j * 0.044, 0.092, 0.046, 0.032, 0.053);
          }
          attach(cap);
          if (!v) trim(0.413, 0.411, 0.12);
          if (v === 1) hoop(gold, 0, 0.224, 0.41, 0.113);
          if (v === 2)
            for (let j = -2; j <= 2; j++)
              gem(gold, 0.135 * j, 0.217, 0.405 - 0.024 * j * j, 0.049, 0.074, 0.028);
        } else if (v === 1) {
          star(gold, 0.21, 0.244, 0.486, 0.192, 10);
          hoop(wood, 0.21, 0.246, 0.526, 0.089);
        } else if (v === 2) {
          box(cream, 0.257, 0.304, 0.497, 0.269, 0.386, 0.031).rotateZ(-0.26);
          for (const s of signs)
            ball(red, 0.249 + s * 0.036, 0.302, 0.533, 0.056, 0.093, 0.023).rotateZ(-s * 0.56);
        }
        break;
      }
      case "Racer":
      case "Astronaut": {
        const space = name === "Astronaut";
        dome(0.78, 0.449, 0.699);
        for (const s of signs) {
          ball(c, 0.684 * s, -0.124, 0, 0.157, 0.332, 0.361);
          rod(silver, 0.797 * s, -0.078, 0, 0.197, 0.148).rotateZ(1.57);
        }
        box(ink, 0, 0.02, 0.617, 1.212, 0.186, 0.174);
        if (space) {
          for (const s of u === 1 ? signs : [1]) aerial(s * 0.578, 0.234, 0, u === 2 ? 2 : 0);
          if (v === 1) cord(gold, 0.079, 0.784, 0.696, 0.04);
          if (v === 2) for (const s of signs) box(cream, s * 0.554, 0.133, 0.461, 0.22, 0.074, 0.229);
        } else {
          if (u === 1)
            for (let j = -1; j <= 1; j++) rod(silver, 0.278 * j, 0.365, 0.272, 0.119, 0.108).rotateX(1.16);
          if (u === 2) bill();
          if (!v)
            for (const s of signs)
              tube(
                [
                  [s * 0.149, 0.106, 0.668, 0.047],
                  [s * 0.146, 0.395, 0.344, 0.048],
                  [s * 0.146, 0.452, 0.016, 0.047],
                  [s * 0.143, 0.397, -0.329, 0.04],
                ],
                cream,
              );
          else if (v === 1) checkers(0.724, 0.655, 0.148);
          else for (const s of signs) star(gold, s * 0.504, 0.212, 0.506, 0.189, 4).rotateZ(0.56);
        }
        break;
      }
      case "Samurai":
        dome();
        brimmed(0.796);
        for (const s of signs) {
          for (let j = 0; j < (u === 0 ? 2 : u === 1 ? 4 : 1); j++)
            box(
              u === 1 && j % 2 ? gold : dark,
              s * (0.63 + 0.043 * j),
              -0.033 - j * 0.095,
              0,
              0.212,
              0.124,
              0.696,
            ).rotateZ(0.29 * s);
          if (!v)
            tube(
              [
                [0, 0.154, 0.572, 0.086],
                [s * 0.298, 0.272, 0.557, 0.09],
                [s * 0.538, 0.648, 0.412, 0.006],
              ],
              gold,
            );
          if (v === 2)
            for (let j = 0; j < 3; j++)
              rod(gold, s * (0.192 + j * 0.136), 0.292 + 0.098 * j, 0.519, 0.054, 0.43, 0.033).rotateZ(
                -s * (0.318 + j * 0.181),
              );
        }
        if (v === 1) ball(gold, 0, 0.315, 0.56, 0.248, 0.248, 0.067);
        break;
      case "Chef":
        bend(g, 0.17, 0.54, 0.27, 9);
        shell([
          [0, 0.554, 0.492, 0],
          [0.236, 0.551, 0.49, 0],
          [0.293, 0.629, 0.548, 0],
          [0.448, 0.604, 0.491, 0],
          [0.454, 0.002, 0.002, 0],
        ]);
        if (u === 0)
          for (let i = -1; i <= 1; i++)
            ball(c, 0.365 * i, 0.48 - 0.065 * Math.abs(i), 0, 0.332, 0.302, 0.468);
        if (u === 1) ball(c, 0.136, 0.454, 0, 0.704, 0.182, 0.534).rotateZ(-0.189);
        if (u === 2) for (let j = -3; j <= 3; j++) box(c, j * 0.144, 0.44, 0.06, 0.173, 0.378, 0.789);
        if (!v) dots(0.546, 0.495, 0.132);
        else
          for (const s of signs) {
            rod(gold, s * 0.066, 0.17, 0.503, 0.02, 0.264).rotateZ(s * 0.36);
            if (v === 1)
              for (let j = 0; j < 3; j++)
                ball(gold, s * (0.069 + j * 0.022), 0.15 + j * 0.052, 0.511, 0.032, 0.063, 0.023).rotateZ(
                  s * 0.466,
                );
            else if (s === 1) ball(silver, 0.024, 0.239, 0.513, 0.063, 0.08, 0.027);
            else for (let j = -1; j <= 1; j++) rod(silver, -0.049 + j * 0.026, 0.231, 0.511, 0.009, 0.104);
          }
        break;
      case "Hard hat":
        dome();
        brimmed(0.78, 0.026);
        box(c, 0, 0.243, 0, 0.165, 0.366, 0.944);
        if (u === 1) {
          hoop(ink, 0, 0.215, 0.611, 0.164);
          ball(cream, 0, 0.211, 0.598, 0.158, 0.157, 0.063);
        }
        if (u === 2) for (const s of signs) box(gold, s * 0.29, 0.298, 0.017, 0.083, 0.232, 0.779);
        if (!v) cord(cream, 0.076, 0.68, 0.581, 0.048);
        else if (v === 1)
          for (let j = -2; j <= 2; j++)
            box(ink, j * 0.11, 0.091, 0.596 - 0.013 * j * j, 0.052, 0.149, 0.029).rotateZ(-0.5);
        else for (const s of signs) box(red, 0, 0.084, 0.625, 0.231, 0.056, 0.036).rotateZ(s > 0 ? 0 : 1.571);
        break;
      case "Viking":
        dome();
        band(silver, 0.683, 0.605);
        horns(u);
        if (!v) dots();
        if (v === 1)
          for (let j = -2; j <= 2; j++)
            gem(ink, j * 0.148, 0.103, 0.617 - 0.019 * j * j, 0.054, 0.089, 0.036);
        if (v === 2) for (let j = -3; j <= 3; j++) hoop(gold, j * 0.154, 0.091, 0.611 - 0.021 * j * j, 0.082);
        break;
      case "Beret":
      case "Flat cap": {
        const flat = name === "Flat cap";
        ball(c, flat ? 0 : 0.127, 0.137, 0.01, 0.684, 0.217, 0.61).rotateZ(u === 1 ? -0.224 : 0.086);
        if (flat || u === 2) bill(dark);
        if (u === 1 && flat)
          for (let j = -2; j <= 2; j++)
            tube(
              [
                [0, 0.347, 0.001, 0.02],
                [0.21 * j, 0.251, 0.353, 0.021],
                [0.251 * j, 0.109, 0.59 - 0.064 * j * j, 0.012],
              ],
              dark,
            );
        if (u === 2 && flat) ball(c, 0, 0.147, 0.478, 0.54, 0.118, 0.439);
        if (!v) {
          rod(ink, 0, 0.364, 0, 0.042, 0.096);
          if (flat) trim(0.68, 0.608, 0.13);
        } else if (v === 1) badge(0.216, 0.139, 0.561, 0);
        else if (flat) feather(0.354, 0.096, 0.489);
        else bow(-0.281, 0.135, 0.56);
        break;
      }
      case "Bandana": {
        band(c, 0.665, 0.599);
        const knot = group(g, [-0.59, 0, 0.32][u], [0.079, 0.069, 0.216][u], [0, -0.549, 0.406][u]);
        flex(knot, {
          mode: "bend",
          axis: "x",
          pivot: [0, 0, 0],
          length: -0.36,
          rate: 12,
          strength: 0.23,
          wind: 0.82,
        });
        knot.rotation.y = u === 1 ? -1.57 : 0;
        for (const s of signs) box(c, -0.164, s * 0.067, 0, 0.407, 0.117, 0.117).rotateZ(-s * 0.496);
        attach(g);
        if (v === 0) cord(cream, 0.045, 0.666, 0.601, 0.021);
        if (v === 1) skull(0.594);
        if (v === 2) dots(0.669, 0.602, 0.072);
        break;
      }
      case "Bucket":
        shell([
          [0, 0.614, 0.533, 0],
          [0.342, 0.502, 0.457, 0],
          [0.392, 0.479, 0.428, 0],
          [0.394, 0.001, 0.001, 0],
        ]);
        brimmed(0.86, -0.136);
        if (u === 1) for (const s of signs) box(wood, s * 0.51, 0.187, 0.21, 0.236, 0.182, 0.195);
        if (u === 2)
          tube(
            [
              [-0.573, 0.079, 0.135, 0.016],
              [-0.497, -0.237, 0.214, 0.025],
              [0, -0.315, 0.569, 0.021],
              [0.497, -0.237, 0.214, 0.025],
              [0.573, 0.079, 0.135, 0.016],
            ],
            wood,
          );
        if (!v) box(cream, 0, 0.19, 0.506, 0.274, 0.146, 0.057);
        if (v === 1)
          tube(
            [
              [0, 0.313, 0.518, 0.023],
              [0.05, 0.115, 0.532, 0.022],
              [0.126, 0.198, 0.531, 0.008],
            ],
            silver,
          );
        if (v === 2) flower(0, 0.189, 0.526);
        break;
      case "Frog":
        bend(g, 0.21, 0.28, 0.22);
        dome();
        for (const s of signs) {
          ball(c, 0.362 * s, 0.332, 0.177, 0.209, 0.206, 0.204);
          ball(cream, 0.362 * s, 0.373, 0.331, 0.129, 0.118, 0.063);
          ball(ink, 0.365 * s, 0.366, 0.381, 0.069, v === 1 || (v === 2 && s === 1) ? 0.018 : 0.079, 0.032);
          if (u === 1)
            for (let j = 0; j < 3; j++)
              ball(dark, s * (0.334 + j * 0.101), 0.126, 0.514 - j * 0.06, 0.052, 0.041, 0.049);
          if (u === 2)
            for (let j = -1; j <= 1; j++)
              gem(red, s * 0.691, 0.133 + j * 0.117, 0, 0.087, 0.247, 0.107).rotateZ(-s * (1.247 - 0.42 * j));
        }
        break;
      case "Detective":
      case "Ushanka": {
        const fur = name === "Ushanka";
        dome();
        if (fur) box(cream, 0, 0.186, 0.441, 1.049, 0.283, 0.336);
        else bill();
        for (const s of signs) {
          const up = u === 1 || (u === 2 && s === 1);
          if (!up) bend(group(g), 0.1, -0.52, 0.15, 10);
          box(c, s * (up ? 0.414 : 0.644), up ? 0.298 : -0.129, 0, 0.212, 0.607, 0.534).rotateZ(
            s * (up ? 1.087 : 0.298),
          );
          attach(g);
        }
        if (!v) badge(0, 0.176, 0.591, 0, 0.097);
        if (v === 1 && fur) {
          for (const s of signs) ball(wood, s * 0.091, 0.255, 0.629, 0.058, 0.061, 0.031);
          ball(wood, 0, 0.174, 0.632, 0.114, 0.096, 0.04);
        }
        if (v === 1 && !fur) hoop(gold, 0.286, 0.157, 0.537, 0.171);
        if (v === 2 && fur) star(teal, 0, 0.196, 0.633, 0.131, 6);
        if (v === 2 && !fur) feather(0.282, 0.127, 0.484);
        break;
      }
      case "Hood":
        bend(g, 0.15, 0.4, 0.1);
        dome(0.748, 0.443, 0.659);
        for (const s of signs) {
          ball(c, s * 0.606, -0.12, 0.043, 0.181, 0.417, 0.442);
          if (u === 1)
            tube(
              [
                [0, -0.086, 0.707, 0.04],
                [s * 0.328, 0.112, 0.647, 0.065],
                [s * 0.649, 0.009, 0.275, 0.04],
              ],
              dark,
            );
          if (u === 2) ball(c, 0.479 * s, 0.371, 0, 0.178, 0.189, 0.114);
          if (!v) gem(gold, 0.601 * s, -0.126, 0.479, 0.076);
          else
            for (let i = -1; i <= 1; i++)
              box(v === 1 ? cream : wood, 0.597 * s, -0.128 + 0.087 * i, 0.47, 0.162, 0.038, 0.069).rotateZ(
                v === 1 ? 0.437 * i : 0,
              );
        }
        break;
      case "Goggles":
        band(wood, 0.649, 0.551);
        for (let j = 0; j < u + 1; j++)
          for (const s of signs) {
            const x = u === 1 ? 0 : s * (u === 0 ? 0.238 : 0.146 + j * 0.161);
            if (u === 1 && (s === 1 || j)) continue;
            const w = [0.228, 0.501, 0.105][u];
            ball(ink, x, 0.126, 0.519, w, u === 2 ? 0.121 : 0.207, 0.111);
            hoop(c, x, 0.126, 0.591, w, u === 2 ? 0.107 : 0.201);
          }
        if (v === 0) rod(gold, 0, 0.25, 0.509, 0.046, 0.096);
        if (v === 1) dots(0.642, 0.556, 0.069);
        if (v === 2) box(silver, 0, 0.325, 0.542, 0.926, 0.066, 0.212);
        break;
      case "Newspaper":
        for (const s of signs) box(c, 0.281 * s, 0.189, 0, 0.774, 0.099, 0.629).rotateZ(-s * 0.62);
        box(cream, 0, 0.032, 0.327, 1.362, 0.167, 0.112);
        if (u === 1) flower(0.391, 0.16, 0.323);
        if (u === 2) band(ink);
        if (!v) for (let j = -1; j <= 1; j++) box(ink, 0, 0.03 + j * 0.039, 0.391, 0.962, 0.018, 0.017);
        if (v === 1)
          for (let j = -1; j <= 1; j++) star([red, teal, gold][j + 1], 0.227 * j, 0.059, 0.397, 0.093);
        if (v === 2) checkers(0.702, 0.39, 0.006);
        break;
      case "Halo":
        flex(g, { mode: "swing", pivot: [0, 0, 0], strength: 0.22, rate: 6, wind: 0.55 });
        cord(c, 0.409, 0.677, 0.639, 0.053);
        if (u === 1) cord(gold, 0.561, 0.559, 0.529, 0.036);
        if (u === 2)
          for (let j = 0; j < 12; j++) {
            const t = j * 0.524;
            gem(gold, 0.732 * Math.sin(t), 0.419, 0.682 * Math.cos(t), 0.044, 0.163, 0.051)
              .rotateY(t)
              .rotateX(1.46);
          }
        if (v === 0) wings(0.599, 0.086, 0);
        if (v === 1)
          for (const s of signs) gem(teal, s * 0.684, 0.191, 0, 0.092, 0.339, 0.047).rotateZ(-s * 0.456);
        if (v === 2) {
          wings(0.599, 0.086, 0);
          wings(0.647, -0.191, 0);
        }
        break;
      case "Flower crown":
        cord(leaf, 0.035, 0.605, 0.549, 0.113);
        for (let j = 0; j < 10; j++) {
          const t = j * 0.628;
          const cluster = group(g, 0.618 * Math.sin(t), 0.099, 0.554 * Math.cos(t));
          flex(cluster, {
            mode: "swing",
            pivot: [0, -0.07, 0],
            strength: 0.23,
            rate: 11 + (j % 4),
            wind: 0.68,
          });
          cluster.rotation.y = t;
          if (u === 0) {
            star(cream, 0, 0, 0, 0.184, 7);
            ball(c, 0, 0, 0.046, 0.063, 0.063, 0.041);
          }
          if (u === 1) {
            ball(c, 0, 0, 0, 0.131, 0.126, 0.069);
            hoop(dark, 0, 0, 0.057, 0.067);
          }
          if (u === 2) star(j % 2 ? c : gold, 0, 0, 0, 0.169, j % 2 ? 5 : 4);
          if (!v) ball(leaf, 0.125, -0.069, 0, 0.072, 0.137, 0.046).rotateZ(-0.916);
          if (v === 1)
            for (let i = 0; i < 3; i++)
              gem(leaf, 0.124, 0.095, 0.034, 0.043, 0.181, 0.028).rotateZ(-i * 0.452);
          if (v === 2) ball(red, 0.145, -0.087, 0.047, 0.068, 0.072, 0.076);
        }
        break;
      case "Jester":
        dome();
        for (const j of u === 1 ? [-1, 1] : u === 2 ? [1] : [-1, 0, 1]) {
          const point = group(g);
          if (j)
            flex(point, {
              mode: "bend",
              axis: "x",
              pivot: [j * 0.26, 0, 0],
              length: j * 0.49,
              strength: 0.42,
              rate: 9 + j,
              wind: 0.56,
            });
          else bend(point, 0.24, 0.48, 0.35);
          const x = j * 0.752,
            y = j ? 0.39 : 0.712;
          tube(
            [
              [j * 0.269, 0.146, 0, 0.263],
              [j * 0.464, 0.47, 0, 0.183],
              [j * 0.666, j ? 0.541 : 0.634, 0, 0.089],
              [x, y, 0, 0.013],
            ],
            j ? c : dark,
          );
          if (!v) {
            rod(gold, x, y - 0.033, 0, 0.109, 0.132, 0.292);
            ball(ink, x, y - 0.106, 0, 0.039, 0.042, 0.041);
          }
          if (v === 1) star(gold, x, y, 0, 0.154);
          if (v === 2) ball(cream, x, y, 0, 0.146, 0.143, 0.14);
          attach(g);
        }
        break;
      case "Pumpkin":
        for (let j = -2; j <= 2; j++) ball(c, 0.239 * j, 0.144, 0, 0.296, 0.317, 0.592 - 0.066 * Math.abs(j));
        tube(
          [
            [0, 0.347, 0, 0.087],
            [-0.046, 0.552, 0, 0.055],
            [0.127, 0.635, 0, 0.017],
          ],
          leaf,
        );
        if (u === 1)
          tube(
            [
              [0, 0.464, 0, 0.051],
              [0.317, 0.512, 0, 0.035],
              [0.611, 0.196, 0.308, 0.019],
              [0.795, 0.28, 0.284, 0.008],
            ],
            leaf,
          );
        if (u === 2)
          for (const s of signs) ball(leaf, 0.164 * s, 0.472, 0, 0.19, 0.042, 0.11).rotateZ(s * 0.396);
        if (v === 1)
          for (const s of signs) gem(ink, s * 0.201, 0.219, 0.554, 0.083, 0.106, 0.041).rotateZ(s * 0.381);
        if (v === 2) for (const s of signs) star(cream, s * 0.254, 0.195, 0.539, 0.138);
        break;
      case "Mariner":
        shell([
          [0, 0.516, 0.514, 0],
          [0.137, 0.578, 0.548, 0],
          [0.263, 0.681, 0.647, 0],
          [0.334, 0.689, 0.661, 0],
          [0.351, 0.01, 0.01, 0],
        ]);
        band(ink, 0.579, 0.573);
        if (u !== 1) bill(ink);
        if (u === 2) laurel();
        if (!v) star(gold, 0, 0.22, 0.636, 0.117);
        if (v === 1) {
          hoop(gold, 0, 0.298, 0.667, 0.043);
          rod(gold, 0, 0.197, 0.657, 0.022, 0.221);
          tube(
            [
              [-0.16, 0.17, 0.652, 0.009],
              [0, 0.113, 0.664, 0.025],
              [0.16, 0.17, 0.652, 0.009],
            ],
            gold,
          );
        }
        if (v === 2) badge(0, 0.25, 0.66, 2);
        break;
      case "Party cone":
        bend(g, 0.28, 0.65, 0.18);
        rod(c, 0, 0.381, 0, 0.421, 0.826, 0.032);
        if (!u) ball(cream, 0, 0.812, 0, 0.113, 0.126, 0.117);
        if (u === 1) star(gold, 0, 0.836, 0, 0.192);
        if (u === 2)
          for (const s of signs)
            tube(
              [
                [0, 0.783, 0, 0.044],
                [0.113 * s, 0.941, 0, 0.031],
                [0.263 * s, 0.711, 0, 0.016],
              ],
              s > 0 ? cream : red,
            );
        for (let i = 0; i < 3; i++) {
          const r = 0.328 - i * 0.083;
          if (!v) cord(gold, 0.161 + i * 0.17, r, r, 0.079);
          if (v === 1)
            for (let j = -2; j <= 2; j++)
              ball(
                j % 2 ? cream : red,
                r * Math.sin(j),
                0.161 + i * 0.17,
                r * Math.cos(j),
                0.052,
                0.052,
                0.052,
              );
          if (v === 2) cord(cream, 0.16 + i * 0.17, r, r, 0.072).rotateY(0.26);
        }
        break;
      case "Mushroom": {
        bend(g, 0.075, 0.43, 0.19, 10);
        const w = [0.871, 0.622, 1.012][u],
          h = [0.535, 0.774, 0.364][u];
        shell([
          [-0.031, 0.001, 0.001, 0],
          [-0.006, 0.58, 0.495, 0],
          [0.071, w, 0.881 * w, 0],
          [h * 0.444, w * 0.962, w * 0.842, 0],
          [h * 0.836, w * 0.595, w * 0.526, 0],
          [h, 0.168, 0.139, 0],
          [h, 0.001, 0.001, 0],
        ]);
        for (let j = -3; j <= 3; j++) {
          const t = j * 0.589,
            x = w * 0.961 * Math.sin(t),
            z = w * 0.839 * Math.cos(t);
          if (!v) ball(cream, x, h * 0.448, z, 0.092, 0.107, 0.085);
          if (v === 1)
            tube(
              [
                [x, h * 0.447, z, 0.026],
                [x * 0.959, h * 0.27, z * 0.961, 0.029],
                [x * 0.716, 0.002, z * 0.701, 0.031],
              ],
              cream,
            );
          if (v === 2) star(gold, x, h * 0.453, z, 0.11).rotateY(t);
        }
        break;
      }
      case "Spartan":
        bend(g, 0.34, 0.53, 0.21);
        dome();
        band(silver, 0.667, 0.61);
        for (const s of u === 2 ? signs : [1]) {
          const brush = group(g, u === 2 ? 0.15 * s : 0, 0.084, 0);
          if (u === 1) brush.rotation.y = 1.571;
          for (let j = -4; j <= 4; j++) {
            const t = j * 0.272;
            box(
              j % 2 ? red : "#872742",
              0,
              0.478 * Math.cos(t),
              0.511 * Math.sin(t),
              0.145,
              0.369,
              0.164,
            ).rotateX(t);
          }
        }
        attach(g);
        if (!v) box(gold, 0, -0.089, 0.617, 0.114, 0.417, 0.129);
        if (v === 1)
          for (const s of signs) box(gold, s * 0.56, -0.111, 0.338, 0.139, 0.493, 0.301).rotateZ(-s * 0.377);
        if (v === 2) laurel();
        break;
    }
  }
  if (a.head && ![6, 30].includes(a.head)) {
    // A fitted liner underneath the headpiece makes contact across all head
    // profiles. It stays underneath the brim during turns.
    const liner = group(hat, 0, -0.029, 0);
    liner.userData.surface = "cloth";
    const color = options.head[a.head] === "Wizard" ? wood : "#473345";
    ball(color, 0, -0.016, -0.014, 0.496, 0.115, 0.399);
  }
  if (a.pin) {
    // Mount badges on the foremost surface below the crown instead of a
    // fixed offset. A short shank seats the clasp on a sloped brim.
    hat.updateWorldMatrix(true, true);
    const x = a.head ? 0.274 : 0.156,
      y = a.head ? 0.119 : top - hat.position.y - 0.092;
    const ray = new T.Raycaster(
      new T.Vector3(x, y, 2).applyMatrix4(hat.matrixWorld),
      new T.Vector3(0, 0, -1),
    );
    const hit = ray.intersectObjects(hat.children, true)[0];
    root.children[0].updateWorldMatrix(true, false);
    const fallback = ray.intersectObject(root.children[0], true)[0];
    const mount = hit ?? fallback;
    const z = mount ? hat.worldToLocal(mount.point).z : 0.366;
    const { g: pin, c, name } = item("pin", hat, x, y, z + 0.029);
    if ([1, 2, 3].includes(a.pin))
      flex(pin, { mode: "bend", pivot: [0, 0, 0], length: 0.37, rate: 12, strength: 0.34, wind: 0.88 });
    else
      flex(pin, {
        mode: "swing",
        pivot: [0, 0, 0],
        rate: 15,
        strength: a.pin === 5 ? 0.22 : 0.084,
        wind: 0.53,
      });
    const u = variant(a, "pin", 0),
      v = variant(a, "pin", 1);
    rod(wood, 0, 0, -0.07, 0.053, 0.203).rotateX(1.571);
    const heart = (x: number, y: number) => {
      for (const s of signs) ball(red, x + s * 0.041, y, 0.053, 0.068, 0.11, 0.03).rotateZ(-s * 0.618);
    };
    const bloom = (x: number, y: number, n: number) => {
      for (let j = 0; j < n; j++) {
        const t = (j * Math.PI * 2) / n;
        ball(c, x + 0.092 * Math.sin(t), y + 0.092 * Math.cos(t), 0, 0.071, 0.107, 0.037).rotateZ(-t);
      }
    };
    switch (name) {
      case "Feather":
        for (const s of signs)
          tube(
            [
              [0, 0, 0, 0.021],
              [0.081 + s * 0.059, 0.191, 0, 0.065],
              [0.187 + s * 0.038, 0.34, 0, 0.058],
              [0.283, 0.496, 0, 0.001],
            ],
            c,
          );
        tube(
          [
            [0, 0, 0.049, 0.02],
            [0.12, 0.244, 0.059, 0.009],
            [0.268, 0.461, 0, 0.002],
          ],
          cream,
        );
        if (u === 1) {
          ball(teal, 0.195, 0.358, 0.061, 0.068, 0.095, 0.026);
          gem(ink, 0.19, 0.369, 0.089, 0.039);
        }
        if (u === 2)
          for (let i = 0; i < 3; i++)
            gem(ink, 0.123 + i * 0.031, 0.154 + 0.067 * i, 0, 0.069, 0.122, 0.046).rotateZ(-1.159);
        if (v === 0) ball(gold, 0, 0, 0, 0.069, 0.071, 0.057);
        if (v === 1) for (const s of signs) ball(red, 0.096 * s, 0, 0.038, 0.127, 0.066, 0.046);
        if (v === 2) gem(teal, 0, 0, 0.047, 0.097, 0.126, 0.039);
        break;
      case "Sprout":
        rod(leaf, 0, 0.111, 0, 0.022, 0.263);
        for (const s of u === 2 ? [1] : signs)
          ball(c, 0.107 * s, 0.174, 0, 0.063, 0.159, 0.051).rotateZ(-s * 0.902);
        if (u === 1) ball(c, 0, 0.277, 0, 0.09, 0.128, 0.043);
        if (!v) gem(gold, 0, 0.227, 0.054, 0.047, 0.09, 0.043);
        if (v === 1) ball(red, 0, 0.18, 0.057, 0.086, 0.093, 0.062);
        if (v === 2) star(cream, 0, 0.222, 0.063, 0.139, 7);
        break;
      case "Flag":
        rod(gold, 0, 0.219, 0, 0.027, 0.476);
        if (!u) box(c, 0.169, 0.36, 0, 0.336, 0.21, 0.043);
        if (u === 1) rod(c, 0.182, 0.361, 0, 0.121, 0.377, 0.012).rotateZ(-1.571);
        if (u === 2)
          for (const s of signs) box(c, 0.154, 0.362 + s * 0.063, 0, 0.321, 0.11, 0.064).rotateZ(s * 0.12);
        if (!v) box(cream, 0.113, 0.362, 0.089, 0.063, 0.162, 0.038);
        if (v === 1) star(gold, 0.107, 0.366, 0.112, 0.089);
        if (v === 2)
          for (const s of signs) box(cream, 0.107, 0.365, 0.112, 0.128, 0.04, 0.028).rotateZ(s * 0.789);
        break;
      case "Beacon":
        for (const s of u === 2 ? signs : [0]) {
          rod(c, 0.063 * s, 0.174, 0, u === 0 ? 0.062 : 0.026, 0.357).rotateZ(-s * 0.296);
          if (!v) ball(red, s * 0.12, 0.361, 0, 0.091, 0.097, 0.093);
          if (v === 1) gem(teal, s * 0.12, 0.361, 0, 0.083, 0.149, 0.081);
          if (v === 2) star(gold, s * 0.12, 0.361, 0, 0.13);
        }
        break;
      case "Ribbon":
      case "Flower":
        if (name === "Ribbon" && u !== 2)
          for (const s of signs) {
            if (u === 0) ball(c, 0.112 * s, 0.029, 0, 0.127, 0.09, 0.046).rotateZ(0.311 * s);
            else hoop(c, 0.107 * s, 0.022, 0, 0.119, 0.089);
            box(c, 0.074 * s, -0.086, 0, 0.092, 0.22, 0.031).rotateZ(s * 0.355);
          }
        else bloom(0, 0, name === "Ribbon" ? 8 : [5, 3, 11][u]);
        if (v === 0) ball(gold, 0, 0, 0.05, 0.073, 0.073, 0.04);
        if (v === 1) {
          if (name === "Ribbon") heart(0, 0);
          else gem(teal, 0, 0, 0.081, 0.086);
        }
        if (v === 2) {
          ball(cream, 0, 0, 0.083, 0.086, 0.087, 0.07);
          hoop(wood, 0, 0, 0.049, 0.094);
        }
        break;
      case "Lightning":
        if (u === 2) star(c, 0, 0.132, 0, 0.237, 8);
        else
          for (const s of u ? signs : [0])
            for (const j of signs)
              gem(c, s * 0.122 + j * 0.034, 0.156 + j * 0.084, 0, 0.076, 0.165, 0.039).rotateZ(-0.69);
        if (!v) for (let j = -1; j <= 1; j++) ball(cream, j * 0.073, 0, 0.05, 0.088, 0.067, 0.036);
        if (v === 1) hoop(gold, 0, 0.084, 0.052, 0.166);
        if (v === 2) star(gold, 0, 0, 0.056, 0.129);
        break;
      case "Satellite":
        for (const s of v === 1 ? signs : [0]) rod(c, s * 0.05, 0.168, 0, 0.029, 0.374);
        if (v === 2) for (const s of signs) hoop(gold, s * 0.131, 0.213, 0, 0.071);
        if (!u) rod(c, 0, 0.341, 0, 0.079, 0.157, 2.2).rotateZ(-0.602);
        if (u === 1)
          for (const s of signs) box(c, s * 0.115, 0.348, 0, 0.219, 0.152, 0.067).rotateZ(s * 0.34);
        if (u === 2) hoop(c, 0, 0.391, 0, 0.174);
        break;
    }
  }
  if (a.ears)
    for (const s of signs) {
      const { g, c, name } = item("ears", root, s * side * 0.846, top * 0.413, -0.047);
      const u = variant(a, "ears", 0),
        v = variant(a, "ears", 1);
      if (name === "Antennae")
        flex(g, {
          mode: "bend",
          pivot: [0, 0, 0],
          length: 0.69,
          rate: 11 + s,
          strength: a.head ? 0.19 : 0.38,
          wind: 0.65,
        });
      if (name === "Fins" || name === "Long ears")
        flex(g, {
          mode: "bend",
          axis: "x",
          pivot: [0, 0, 0],
          length: s * (a.head ? 0.45 : 0.29),
          rate: 10 + s,
          strength: a.head ? 0.23 : 0.44,
          wind: 0.6,
        });
      if (name === "Cat ears" || name === "Elf ears")
        flex(g, {
          mode: "swing",
          pivot: [0, 0, 0],
          strength: name === "Cat ears" ? 0.19 : 0.087,
          rate: 18 + s,
          wind: 0.26,
          twitch: s,
        });
      const covered = !!a.head;
      const out = covered ? 0.296 : 0.131;
      const t = (points: number[][], color = c) =>
        tube(
          points.map(([x, y, z, r]) => [s * x, y, z, r]),
          color,
        );
      if (covered) {
        g.rotation.z = -s * 0.38;
        g.position.y -= 0.106;
      }
      if (name === "Antlers" || name === "Antennae") {
        const stag = name === "Antlers";
        const end = out + 0.266;
        t([
          [0, 0, 0, 0.065],
          [out, 0.258, 0, stag && u === 1 ? 0.152 : 0.046],
          [end, 0.516, 0, 0.056],
          [end + (u === 2 ? -0.08 : 0.07), 0.734, 0, 0.025],
        ]);
        if (stag) {
          for (let j = 0; j < [3, 4, 2][u]; j++) {
            const x = out + 0.116 * j,
              y = 0.247 + 0.126 * j;
            t([
              [x, y, 0, 0.043],
              [x - 0.08, y + 0.128, 0, 0.031],
              [x - 0.084, y + 0.217, 0, 0.006],
            ]);
            if (v)
              ball(
                v === 1 ? cream : red,
                s * (x - 0.084),
                y + 0.217,
                0,
                0.072,
                v === 1 ? 0.049 : 0.081,
                0.072,
              );
          }
        } else {
          if (u === 1)
            for (let j = 0; j < 3; j++)
              box(silver, s * (out + 0.074 * j), 0.264 + 0.08 * j, 0, 0.111, 0.077, 0.12);
          if (u === 2) hoop(c, s * end, 0.597, 0, 0.129);
          const x = (end + (u === 2 ? -0.08 : 0.07)) * s;
          if (!v) ball(gold, x, 0.727, 0, 0.104, 0.105, 0.1);
          if (v === 1) star(gold, x, 0.721, 0, 0.146);
          if (v === 2)
            for (const d of signs)
              ball(red, x + 0.039 * d, 0.731, 0, 0.073, 0.118, 0.063).rotateZ(-d * 0.638);
        }
      } else if (name === "Horns") {
        t([
          [0, 0, 0, 0.199],
          [out, 0.177, 0, 0.165],
          ...(u === 1
            ? [
                [out + 0.248, 0.222, 0, 0.141],
                [out + 0.223, -0.08, 0.144, 0.092],
                [out + 0.099, -0.043, 0.213, 0.004],
              ]
            : u === 2
              ? [
                  [out - 0.031, 0.346, 0, 0.12],
                  [out + 0.12, 0.508, 0, 0.001],
                ]
              : [
                  [out + 0.17, 0.426, 0, 0.081],
                  [out + 0.135, 0.623, 0, 0.002],
                ]),
        ]);
        if (v === 1)
          for (let j = 0; j < 2; j++)
            ring(gold, s * (out + 0.03 * j), 0.15 + j * 0.074, 0, 0.17, 0.172, 0.263).rotateY(s * 0.38);
        if (v === 2)
          for (let j = 0; j < 3; j++)
            gem(cream, s * (out + 0.063 * j), 0.17 + j * 0.052, 0.097, 0.057, 0.134, 0.061);
      } else if (name === "Fins") {
        for (let j = 0; j < [1, 3, 5][u]; j++)
          gem(c, s * 0.224, 0.205 - j * 0.064, 0, 0.143, 0.39, 0.081).rotateZ(-s * (1.07 + j * 0.169));
        if (!v) box(cream, s * 0.273, 0.179, 0.081, 0.314, 0.031, 0.025).rotateZ(s * 0.456);
        else
          for (let j = 0; j < 3; j++)
            ball(
              v === 1 ? gold : cream,
              s * (0.183 + 0.082 * j),
              0.162 + j * 0.042,
              0.081,
              0.036,
              v === 1 ? 0.038 : 0.161,
              0.034,
            );
      } else {
        const cat = name === "Cat ears",
          elf = name === "Elf ears";
        const flop = !cat && !elf && (u === 1 || (u === 2 && s > 0));
        const tip = flop ? -0.244 : cat ? [0.451, 0.626, 0.255][u] : elf ? [0.538, 0.179, 0.359][u] : 0.817;
        const reach = out + (elf ? 0.394 : flop ? 0.264 : cat ? 0.06 : 0.085);
        t([
          [0, 0, 0, 0.171],
          [out * 0.71, 0.178, 0, 0.186],
          [reach, tip, 0, elf || cat ? 0.004 : 0.076],
        ]);
        if (elf && u === 2) gem(c, s * reach * 0.727, 0.079, 0, 0.084, 0.311, 0.076).rotateZ(-s * 1.279);
        if (!cat && !elf) {
          ball("#e87879", s * out, 0.134, 0.152, 0.076, 0.134, 0.041).rotateZ(-s * 0.493);
          if (v === 1)
            for (const j of signs) ball(cream, s * out, 0.134 + 0.05 * j, 0.19, 0.021, 0.023, 0.023);
          if (v === 2)
            for (const d of signs) ball(red, s * out + 0.076 * d, 0.093, 0.188, 0.094, 0.068, 0.039);
        } else if (v === 1) hoop(gold, s * out, 0.068, 0.159, 0.089);
        else if (v === 2)
          for (const j of [-1, 0, 1])
            gem(elf ? teal : gold, s * out, 0.152 + j * 0.073, 0.162, 0.049, 0.05, 0.046);
      }
    }
  attach(root);
}
