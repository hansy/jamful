import * as T from "three";
import { tools, cream, gold, ink, silver, type Kit } from "./kit";
import { variant } from "./variants";
import { proportion, eyeScale, size } from "./catalog";
import { surface } from "./tailoring";
import { flex } from "./physics";
type Knot = [number, number, number, number];

// Keep roots rigid. For decorated locks the clasp and all of the fibers
// belong to a single bending frame, so they cannot drift apart.
function tress(
  node: T.Object3D,
  length: number,
  strength: number,
  rate: number,
  wind: number,
  pivot: [number, number, number] = [0, 0, 0],
) {
  flex(node, { pivot, axis: "y", length, strength, rate, wind, mode: "bend" });
}
function catmull(t: number, a: number, b: number, c: number, d: number) {
  return b + 0.5 * t * (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * b - a - 3 * c + d)));
}
const signs = [-1, 1];
export function shade(color: string, factor: number) {
  const c = new T.Color(color).multiplyScalar(factor);
  if (factor > 1) c.lerp(new T.Color(cream), 0.066);
  return "#" + c.getHexString();
}

// Fluted, tapered sweeps. Each control point specifies a center and radius.
// Only finite authored shapes enter the shared cache. The body fit comes
// from transforms around their roots, so sliders do not create new shapes.
export function sculpt(k: Kit) {
  const { part, shape, low, rod, gem, star, ball } = tools(k);
  function lock(c: string, path: Knot[], x = 0, y = 0, z = 0, bends = 0) {
    const geo = shape("fiber" + JSON.stringify(path) + ":" + bends, () => {
      const curve = new T.CatmullRomCurve3(path.map(([x, y, z]) => new T.Vector3(x, y, z)));
      const n = bends || Math.max(low ? 7 : 14, (path.length - 1) * (low ? 2 : 6)),
        m = low ? 10 : 30;
      const geo = new T.TubeGeometry(curve, n, 1, m),
        p = geo.attributes.position;
      const cen = new T.Vector3(),
        v = new T.Vector3();
      for (let i = 0; i <= n; i++) {
        const u = i / n;
        curve.getPointAt(u, cen);
        const f = curve.getUtoTmapping(u, 0) * (path.length - 1),
          j = Math.min(Math.floor(f), path.length - 2);
        const local = f - j;
        const r = Math.max(
          0.001,
          catmull(
            local,
            path[Math.max(0, j - 1)][3],
            path[j][3],
            path[j + 1][3],
            path[Math.min(path.length - 1, j + 2)][3],
          ),
        );
        for (let h = 0; h <= m; h++) {
          const idx = i * (m + 1) + h;
          v.fromBufferAttribute(p, idx).sub(cen);
          const a = (2 * Math.PI * h) / m;
          const flute = 1 + (low ? 0 : 0.057 * Math.cos(a * 6 + u * 3)) + 0.034 * Math.sin(3 * a + u * 6);
          v.multiplyScalar(r * flute).add(cen);
          p.setXYZ(idx, v.x, v.y, v.z);
        }
      }
      geo.computeVertexNormals();
      // TubeGeometry duplicates the UV seam. Average the two normal
      // columns after tapering to avoid a highlight down one side.
      const normals = geo.attributes.normal;
      for (let i = 0; i <= n; i++) {
        const from = i * (m + 1),
          to = from + m;
        v.fromBufferAttribute(normals, from).add(cen.fromBufferAttribute(normals, to)).normalize();
        normals.setXYZ(from, v.x, v.y, v.z);
        normals.setXYZ(to, v.x, v.y, v.z);
      }
      return geo;
    });
    const o = part(geo, c, x, y, z, 1, 1, 1);
    o.userData.surface = "hair";
    return o;
  }
  function clasp(kind: number, x: number, y: number, z: number, r: number) {
    if (kind === 0) {
      rod(gold, x, y, z, r, r * 0.81).userData.surface = "metal";
      if (!low)
        for (const s of signs)
          rod(cream, x, y + s * r * 0.31, z, r * 1.02, r * 0.085).userData.surface = "metal";
    } else if (kind === 1) {
      for (const s of signs)
        gem("#ef435b", x + s * r * 0.81, y, z + r * 0.62, r * 1.02, r * 0.85, r * 0.54).rotateZ(s * 0.2);
      ball(gold, x, y, z + r * 0.96, r * 0.49, r * 0.48, r * 0.27);
    } else {
      rod(ink, x, y, z, r, r * 0.56);
      gem("#50ffe5", x, y, z + r, r * 0.72, r * 1.12, r * 0.56).userData.surface = "glass";
    }
  }
  function ornament(kind: number, x: number, y: number, z: number, r: number) {
    if (!kind) return;
    if (kind === 1) clasp(0, x, y, z, r);
    else {
      star("#ff8198", x, y, z + r * 0.76, r * 1.2, 6);
      ball(gold, x, y, z + r * 0.95, r * 0.41, r * 0.41, r * 0.2);
    }
  }
  // Three interlaced paths cross with alternating depth. Neighboring
  // strands share a root, then gather inside a cylindrical clasp.
  function braid(c: string, x: number, y: number, z: number, width: number, length: number, trim: number) {
    const strand = [c, shade(c, 0.51), shade(c, 1.38)];
    for (let j = 0; j < 3; j++) {
      const path: Knot[] = [];
      for (let i = 0; i <= 24; i++) {
        const t = i / 24,
          a = t * Math.PI * 2.37 + (j * Math.PI * 2) / 3;
        const r = 1 - 0.38 * t;
        path.push([
          0.55 * Math.sin(a) * r,
          -t,
          0.315 * Math.sin(2 * a) * r,
          i === 0 || i === 24 ? 0.001 : 0.295 * r,
        ]);
      }
      lock(strand[j], path, x, y, z, low ? 27 : 72).scale.set(width, length, width);
    }
    clasp(trim, x, y - length * 0.937, z, width * 0.624);
    lock(
      c,
      [
        [0, 0, 0, 0.001],
        [0, -0.15, 0, 0.52],
        [0.019, -0.76, 0.13, 0.6],
        [0.25, -1.38, 0.16, 0.001],
      ],
      x,
      y - length * 0.95,
      z,
    ).scale.set(width * 0.82, width * 0.604, width * 0.82);
  }
  return { lock, braid, clasp, ornament };
}

export function hair(k: Kit) {
  const { a, side, top, root, item, group, attach } = tools(k);
  const { lock, ornament, braid, clasp } = sculpt(k);
  const first = variant(a, "hair", 0),
    second = variant(a, "hair", 1);
  const closed = !!a.head && ![6, 8, 12, 21, 26, 28, 30, 31].includes(a.head);
  const brim = closed ? Math.max(top - 0.087, a.head === 15 || a.head === 19 ? 0.79 : 0.685) : top + 0.215;
  const { name, c, g } = item("hair", root, 0, brim - 0.185, 0);
  g.userData.surface = "hair";
  const factor = side / 0.72;
  g.scale.set(factor, 1, 1);
  const length = 0.65 + 0.35 * size(a, "hair");
  const shadow = shade(c, 0.643),
    lit = shade(c, 1.28);
  const flat = a.body === 3 || a.body === 1;
  const panel = name === "Mullet" || name === "Bob" || name === "Locks";
  // Leave space for bags and shoulder gear without stiffening the fringe.
  const rear = a.back ? 0.43 : a.outer || a.wear === 2 ? 0.69 : 1;
  const temples = a.shoulders || a.glasses || a.ears ? 0.56 : 1;
  const headOffset = a.body === 0 ? -0.119 : a.body === 2 ? 0.134 : 0;
  // A continuous swept undercut connects fringe, temples and back.
  const crest = name === "Mohawk" || name === "Spikes";
  const cap = mane(k, shadow, [
    [0, 0.175, -0.061, 0.003, 0.003],
    [0, 0.123, -0.101, 0.314, 0.279],
    [0, 0.021, -0.101, 0.557, 0.429],
    [0, -0.145, -0.069, 0.669, 0.537],
    [0, -0.267, -0.104, 0.625, 0.49],
    [0, -0.373, -0.158, 0.448, 0.329],
    [0, -0.426, -0.17, 0.006, 0.005],
  ]);
  cap.position.x = headOffset * 0.75;
  cap.scale.set(crest ? 0.4 : 1, closed ? 0.56 : 1, crest ? 0.472 : 1);
  if (panel || name === "Braids" || name === "Curls") {
    // One continuous back mass closes the space between individually
    // combed locks. It tucks into the crown and narrows at the nape.
    const fall = mane(k, shadow, [
      [0, 0.13, -0.25, 0.001, 0.001],
      [0, 0.061, -0.204, 0.416, 0.263],
      [0, -0.101, -0.235, 0.676, 0.421],
      [0, -0.368, -0.289, 0.716, 0.41],
      [0, -0.673, -0.368, 0.649, 0.337],
      [0, -0.857, -0.433, 0.434, 0.196],
      [0, -0.94, -0.442, 0.001, 0.001],
    ]);
    fall.scale.y = (name === "Bob" ? 0.65 : panel ? 0.97 : 0.606) * length;
    if (a.back) fall.scale.z = 0.905;
    tress(fall, -0.78, 0.11 * rear, 12, 0.14, [0, -0.16, -0.3]);
  }
  if (crest && closed) cap.position.z = -0.28;

  if (name === "Swoop" || name === "Ponytail" || name === "Twin buns") {
    for (let i = -2; i <= 2; i++) {
      const path: Knot[] = [
        [-0.19, 0.051, -0.164, 0.002],
        [-0.179, 0.038, 0.055, 0.125],
        [-0.126, -0.041, 0.175, 0.117],
        [0.104, -0.171, 0.269, 0.117],
        [0.195, -0.291, 0.324, 0.002],
      ];
      const tuft = lock(i % 2 ? lit : c, path, i * 0.182, closed ? -0.027 : 0, 0.016 - 0.027 * i * i);
      tuft.scale.y = closed ? 0.685 : 1;
      tress(tuft, -0.29, closed ? 0.06 : 0.18, 16 + i, 0.3);
    }
  }
  if (
    panel ||
    name === "Curls" ||
    name === "Braids" ||
    name === "Twin buns" ||
    name === "Swoop" ||
    name === "Ponytail"
  ) {
    for (const s of signs) {
      const extent =
        name === "Mullet" ? 1.026 : name === "Bob" ? 0.698 : panel ? 0.843 : name === "Curls" ? 0.74 : 0.51;
      const x = flat ? 0.704 : name === "Swoop" ? 0.551 : 0.649;
      const temple = lock(
        c,
        [
          [0, 0.115, -0.16, 0.001],
          [s * 0.428, -0.116, -0.1, 0.214],
          [s * x, -0.247, 0.033, 0.181],
          [s * (x + 0.068), -extent * 0.77, 0.074, 0.113],
          [s * (x + (name === "Bob" ? -0.091 : 0.027)), -extent, 0.17, 0.001],
        ],
        0,
        0,
        0,
      );
      temple.scale.y = length;
      tress(temple, 0.25 - extent, 0.135 * temples, 13 + s, 0.23, [s * x, -0.25, 0.033]);
    }
  }
  if (panel) {
    for (let i = -3; i <= 3; i++) {
      const x = i * 0.198,
        depth = -0.568 + 0.041 * i * i;
      const dir = Math.sign(i);
      const end =
        name === "Bob"
          ? -0.687
          : name === "Mullet" && second === 1
            ? -1.13 + Math.sin(i * 2) * 0.164
            : -1.12 + 0.021 * i * i;
      const flip = name === "Bob" && second === 1 ? 0.2 : name === "Mullet" && second === 1 ? 0.178 : 0;
      const section = group(g);
      if (name === "Locks" && first === 2) {
        braid(i % 2 ? c : shadow, x, -0.16, depth - 0.028, 0.127, 0.763, second);
        tress(section, -0.842, 0.19 * rear, 9 + i * 0.38, 0.15, [x, -0.16, depth]);
        attach(g);
        continue;
      }
      const dyed = second === 2 && name === "Mullet" && i % 2;
      const shadeColor = dyed ? cream : i % 3 ? c : shadow;
      lock(
        shadeColor,
        [
          [0, 0.097, 0.202, 0.001],
          [0, -0.176, 0.069, 0.184],
          [dir * 0.052, end * 0.62, -0.046, 0.155],
          [dir * (dyed ? 0.167 : 0.084), end * 0.91, -0.101, 0.118],
          [dir * (0.09 + flip), end, -0.15 - flip, 0.002],
        ],
        x,
        0,
        depth,
      ).scale.y = length;
      if (name === "Bob" && second === 2)
        lock(
          cream,
          [
            [0, 0, 0, 0.001],
            [0, -0.06, 0, 0.094],
            [0, -0.16, -0.04, 0.002],
          ],
          x + dir * 0.078,
          end * length + 0.128,
          depth - 0.138,
        );
      if (name === "Locks") {
        if (first === 1) clasp(0, x + dir * 0.068, end * length * 0.75, depth - 0.081, 0.149);
        ornament(second, x + dir * 0.069, end * length * 0.59, depth - 0.079, 0.143);
      }
      const rate = name === "Bob" ? 15 : name === "Mullet" ? 10 : 11;
      tress(section, end * length + 0.17, 0.22 * rear, rate + 0.57 * i, 0.29, [x, -0.17, depth]);
      attach(g);
    }
  }
  if (name === "Curls") {
    for (const s of signs)
      for (let j = 0; j < 3; j++) {
        const path: Knot[] = [];
        for (let i = 0; i <= 14; i++) {
          const t = i / 14,
            theta = t * (second === 1 ? 2.5 : second === 2 ? 3.3 : 4) * Math.PI;
          path.push([
            s * (0.684 + 0.131 * Math.sin(theta)),
            -t * 0.69,
            0.087 * Math.cos(theta),
            !i || i === 14 ? 0.002 : 0.106,
          ]);
        }
        const curl = lock(
          second === 2 && j === 2 ? cream : j === 1 ? lit : c,
          path,
          0,
          -0.03,
          -0.292 + j * 0.238,
        );
        curl.scale.y = length;
        tress(curl, -0.56, 0.21 * temples, 16 + 2 * j + s, 0.27, [s * 0.684, -0.13, 0]);
      }
  }
  if (name === "Mohawk" || name === "Spikes") {
    const n = name === "Mohawk" ? 7 : 9;
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1),
        j = u * 2 - 1;
      const dye =
        second === 1 ? ["#ffca45", "#ee481c"] : second === 2 ? ["#beffff", "#299bea"] : [lit, shadow];
      const along = name === "Mohawk";
      const lean = along ? (first === 1 ? (i % 2 ? -0.26 : 0.26) : 0) : first === 1 ? 0.27 : j * 0.291;
      const h =
        (along ? 0.54 : 0.419) +
        (second === 1 ? 0.107 * Math.sin(i * 3.7) : second === 2 ? 0.115 * (i % 2) : 0) +
        (first === 2 ? 0.12 * Math.cos(5 * i) : 0);
      const x = along ? 0 : j * 0.55;
      const plume = lock(
        i % 3 === 0 ? c : dye[i % 2],
        [
          [0, -0.24, 0, 0.001],
          [0, -0.038, 0, 0.182],
          [lean * 0.43 + (second === 1 ? 0.065 : 0), h * 0.53, -0.093, second === 2 ? 0.092 : 0.127],
          [lean, h, -0.24, 0.001],
        ],
        x,
        -0.069 - Math.abs(j) * 0.139,
        along ? 0.32 - u * 0.78 : -0.061,
      );
      plume.scale.y = length;
      tress(plume, h, closed ? 0.1 * rear : along ? 0.27 : 0.18, 17 + 3 * j, 0.34);
      if (closed) {
        plume.position.z = -0.48 - u * 0.07;
        plume.position.y = -0.17;
        plume.rotation.x = -2.35;
        plume.position.x = along ? j * 0.27 : x;
      }
    }
  }
  if (name === "Twin buns") {
    for (const s of signs) {
      const x = s * 0.622,
        y = closed ? -0.16 : 0.017;
      const bun = group(g);
      for (let j = 0; j < (first === 1 ? 2 : 1); j++) {
        const path: Knot[] = [];
        for (let i = 0; i <= 25; i++) {
          const t = i / 25,
            a = t * Math.PI * (first === 2 ? 3 : 4.7);
          const r = 0.224 * Math.sin(t * Math.PI * 0.87);
          path.push([
            s * Math.cos(a + j * Math.PI) * r,
            Math.sin(a + j * Math.PI) * r,
            -0.16 + t * 0.339,
            i === 0 || i === 25 ? 0.01 : first === 1 ? 0.09 : 0.134,
          ]);
        }
        lock(j ? lit : c, path, x, y, -0.244).scale.y = closed ? 0.79 : length;
      }
      clasp(second, x, y - 0.19, -0.192, 0.157);
      flex(bun, {
        pivot: [x, y - 0.19, -0.192],
        axis: "y",
        length: 0.42,
        strength: closed ? 0.08 : 0.18,
        rate: 17 + s,
        wind: 0.12,
        mode: "swing",
      });
      attach(g);
    }
  }
  if (name === "Ponytail") {
    // A mounted pack occupies the middle of the nape. Comb hair towards
    // one shoulder before the tie, keeping the free tip outside the pack.
    const packed = !!a.back || a.wear === 4;
    const x = first === 2 ? 0.484 : packed ? 0.339 : 0,
      y = first === 1 ? -0.448 : -0.164;
    const shift = packed ? 0.884 / factor - x : 0.203;
    const depth = packed ? -0.499 : -0.586;
    const ponytail = lock(
      c,
      [
        [-x, 0.12, 0.48, 0.001],
        [-x * 0.51, 0.108, 0.247, 0.222],
        [0, 0, 0, 0.132],
        [shift * (packed ? 0.72 : 0.42), -0.305, packed ? -0.033 : -0.219, packed ? 0.167 : 0.205],
        [shift, -0.782, packed ? -0.105 : -0.288, 0.002],
      ],
      x,
      y,
      depth,
    );
    ponytail.scale.y = length * (packed && a.shoulders ? 0.68 : 1);
    tress(ponytail, -0.69, packed ? 0.2 : 0.48 * rear, first === 1 ? 8 : 9, 0.32, [0, -0.092, 0]);
    clasp(second, x, y - 0.025, depth, 0.152);
  }
  if (["Mullet", "Curls", "Bob", "Swoop", "Braids"].includes(name)) {
    const split = name === "Braids" ? 1 : first;
    const n = split === 2 ? 7 : split === 1 ? 4 : 5;
    const z = flat ? 0.516 : closed ? 0.421 : 0.323;
    for (let i = 0; i < n; i++) {
      const j = (i / (n - 1)) * 2 - 1;
      const direction = split === 1 ? Math.sign(j) : split === 2 ? 0 : 1;
      const depth = closed ? 0.122 : name === "Swoop" ? 0.376 : name === "Bob" ? 0.278 : 0.34;
      const fringe = lock(
        i % 2 ? c : lit,
        [
          [-0.15 * direction, 0.036, -0.264, 0.002],
          [-0.132 * direction, -0.014, -0.069, 0.166],
          [0.018 * direction, -depth * 0.63, 0.027, 0.146],
          [0.175 * direction, -depth - (split === 2 ? 0.085 * Math.cos(3 * i) : 0), 0.082, 0.002],
        ],
        j * 0.453,
        0,
        z - (flat ? 0 : j * j * 0.113),
      );
      const eyeClearance = 0.21 + 0.283 * eyeScale(a) + (a.brows ? 0.035 : 0);
      const bottom = g.position.y - depth * length * (closed ? 0.7 : 1);
      const rise = Math.max(0, eyeClearance - bottom);
      fringe.scale.y = length * (closed ? 0.7 : 1) * Math.max(0.61, 1 - rise * 1.8);
      fringe.position.y += Math.min(closed ? 0.046 : 0.105, rise * 0.67);
      fringe.scale.x = (name === "Swoop" ? 1.24 : 1) * (split === 2 ? 0.79 : 1);
      fringe.scale.z = 1.155;
      fringe.position.x += headOffset * 0.462;
      tress(fringe, -depth, closed ? 0.06 : name === "Swoop" ? 0.27 : 0.19, 15 + j * 2.5, 0.39);
    }
    if (name === "Swoop") ornament(second, -0.466, -0.099, z - 0.05, 0.128);
  }
  if (name === "Braids") {
    const count = [2, 1, 4][first];
    for (let i = 0; i < count; i++) {
      const x =
        count === 1
          ? -0.71
          : count === 2
            ? (i ? 1 : -1) * 0.728
            : (i < 2 ? -1 : 1) * (0.627 + (i % 2) * 0.152);
      const plait = group(g);
      // Extend each temple into the tie. Especially with narrow heads and
      // four small plaits, the uppermost woven strand can sit off the scalp.
      lock(
        i % 2 ? lit : c,
        [
          [-0.13 * Math.sign(x), 0.085, -0.236, 0.003],
          [-0.068 * Math.sign(x), 0.047, -0.133, 0.117],
          [0, -0.011, -0.012, count === 4 ? 0.068 : 0.096],
          [0, -0.134, 0, 0.003],
        ],
        x,
        -0.216,
        0.234,
      );
      braid(
        i % 2 ? lit : c,
        x,
        -0.216,
        0.234,
        count === 1 ? 0.198 : count === 2 ? 0.146 : 0.092,
        0.81 * length,
        second,
      );
      tress(plait, -0.9 * length, (count === 4 ? 0.15 : 0.25) * temples, 9 + i * 0.7, 0.18, [
        x,
        -0.216,
        0.234,
      ]);
      attach(g);
    }
  }
}

// Cross sections for a carved beard. Sweep a complete fluted shell before
// layering locks over it, so there is no gap through to the face at any angle.
type Section = [number, number, number, number, number];
function mane(k: Kit, color: string, sections: Section[]) {
  const { low, shape, part } = k;
  const geo = shape("mane" + JSON.stringify(sections), () => {
    const n = low ? 28 : 84,
      l = low ? 2 : 5;
    const p: number[] = [],
      uv: number[] = [],
      idx: number[] = [];
    const curves = [0, 1, 2, 3, 4].map((i) => {
      const curve = new T.CubicInterpolant(
        sections.map((_, j) => j),
        sections.map((row) => row[i]),
        1,
      );
      return (t: number) => curve.evaluate(t)[0];
    });
    const layers = (sections.length - 1) * l;
    for (let j = 0; j <= layers; j++) {
      const u = j / l,
        t = j / layers;
      const [x, y, z, w, d] = curves.map((sample) => sample(u));
      for (let i = 0; i < n; i++) {
        const v = i / n,
          a = v * 2 * Math.PI;
        const ridge = 0.045 * Math.sin(a * 12 + 2.8 * t) + 0.044 * Math.cos(a * 7 - t * 3);
        const r = 1 + ridge * Math.sin(Math.PI * t);
        p.push(x + Math.max(0.002, w) * Math.sin(a) * r, y, z + Math.max(0.002, d) * Math.cos(a) * r);
        uv.push(v, t);
        if (j < layers) {
          const k = j * n + i,
            next = j * n + ((i + 1) % n);
          idx.push(k, k + n, next, next, k + n, next + n);
        }
      }
    }
    const g = new T.BufferGeometry();
    g.setAttribute("position", new T.Float32BufferAttribute(p, 3));
    g.setAttribute("uv", new T.Float32BufferAttribute(uv, 2));
    g.setIndex(idx);
    g.computeVertexNormals();
    return g;
  });
  const node = part(geo, color, 0, 0, 0, 1, 1, 1);
  node.userData.surface = "hair";
  return node;
}

// Sample the apparel pattern at the actual neckline. Project the lower
// hair across the rolled fabric while the root stays anchored to the face.
function neckline(k: Kit) {
  const { a } = k;
  if (!a.wear && !a.shirt && !a.outer) return 0;
  const pad = a.shirt === 9 ? 0.145 : a.shirt ? 0.104 : 0.041;
  const lip = a.wear ? ([6, 8, 10, 12].includes(a.wear) ? 0.214 : 0.122) : a.outer ? 0.081 : 0;
  return surface(k, -0.22, 0, pad + lip)[2];
}

export function beard(k: Kit) {
  const { a, item, root, gem, star, rod, group, attach } = tools(k);
  const { lock, braid, ornament, clasp } = sculpt(k);
  const u = variant(a, "beard", 0),
    v = variant(a, "beard", 1);
  const face = faceDepth(k, 0, -0.098);
  const collar = !!(a.shirt || a.waist || a.wear);
  const mask = a.face === 8;
  const clearance = mask ? 0.52 : a.wear || a.outer ? 0.72 : collar ? 0.88 : 1;
  const shaved = [1, 9, 10].includes(a.beard);
  const startY = mask && !shaved ? -0.351 : a.beard === 1 && a.wear ? -0.062 : a.mustache ? -0.15 : -0.131;
  const startZ = mask && !shaved ? 0.815 : face - 0.031;
  const { c, g, name } = item("beard", root, 0, startY, startZ);
  g.userData.surface = "hair";
  // The upper edge disappears under the skin, the lower edge rolls over
  // the garment. The cuffs stay in the plait's own coordinate frame.
  const target = mask ? 0.943 : Math.max(face + 0.168, neckline(k) + 0.081);
  const forward = target - startZ;
  g.scale.set(
    (0.73 + a.fullness * 0.0054) * Math.min(1, k.side / 0.69),
    (0.75 + 0.25 * size(a, "beard")) * (mask ? 0.78 : 1),
    1,
  );
  const lit = shade(c, 1.23),
    shadow = shade(c, 0.68);
  if (name === "Stubble") {
    for (let i = -5; i <= 5; i++) {
      if ((u === 1 && Math.abs(i) > 2) || (u === 2 && Math.abs(i) < 3)) continue;
      for (let j = 0; j < 2; j++) {
        const x = 0.087 * i + 0.017 * j,
          y = -0.052 * j + 0.003 * i * i - (collar ? -0.025 : 0.036);
        const z = faceDepth(k, x, startY + y) - startZ;
        const tuft = lock(
          c,
          [
            [0, 0.02, -0.08, 0.001],
            [0, 0.006, -0.018, 0.024],
            [0, -0.01, 0.005, 0.026],
            [0.004, -0.062, 0.024, 0.001],
          ],
          x,
          y,
          z,
        );
        tuft.scale.y = 0.66;
        tuft.rotation.z = v === 1 ? 0.65 : v === 2 ? 0.68 * (-1) ** i : 0;
      }
    }
    return;
  }
  if (name === "Sideburns" || name === "Mutton chops") {
    for (const s of signs) {
      const tuft = group(g);
      const chop = name === "Mutton chops";
      const x = 0.549 * s,
        z = faceDepth(k, x, 0.042) - startZ;
      const curl = chop && u === 1;
      const endX = chop ? -0.24 : u === 2 ? 0.079 : -0.075;
      const path: Knot[] = [
        [0.001, 0.38, -0.11, 0.001],
        [0.012, 0.243, -0.04, 0.09],
        [0.015, 0.047, 0.048, chop ? 0.145 : 0.093],
        [endX * 0.65, -0.145, 0.174, chop ? 0.156 : u === 1 ? 0.12 : 0.074],
        [endX, curl ? -0.041 : -0.266, 0.225, u === 1 && !chop ? 0.086 : 0.002],
      ];
      const o = lock(c, path, x, 0, z);
      o.scale.x = s;
      o.scale.z = collar ? Math.min(2.39, Math.max(1, (target - startZ - z - 0.145) / 0.224)) : 1;
      if (chop && u === 2)
        lock(
          lit,
          [
            [0, 0, 0, 0.001],
            [0, -0.14, 0.14, 0.096],
            [0.081, -0.29, 0.18, 0.001],
          ],
          x,
          0,
          z,
        ).scale.x = s;
      ornament(v, x - 0.046 * s, -0.126, z + 0.181 * o.scale.z, 0.102);
      tress(tuft, -0.31, (chop ? 0.12 : 0.07) * clearance, 18 + s, 0.1, [x, 0.045, z]);
      attach(g);
    }
    return;
  }
  const tiny = name === "Soul patch",
    goatee = name === "Goatee";
  const narrow = tiny || goatee;
  const length = tiny ? 0.218 : goatee ? 0.437 : name === "Short" ? 0.306 : name === "Bushy" ? 0.491 : 0.675;
  const span = tiny ? 0.115 : goatee ? 0.215 : 0.468;
  const long = name === "Braided" || name === "Mechanical" || name === "Forked" || name === "Spectral";
  const d = long ? 0.254 : length;
  const drift =
    (name === "Wizard" || name === "Spectral") && u === 1 ? 0.24 : name === "Bushy" && u === 2 ? 0.138 : 0;
  const cowl = mane(k, shadow, [
    [0, 0.052, -0.112, 0.001, 0.001],
    [0, 0, -0.012, span * 0.91, 0.129],
    [0, -d * 0.37, 0.105, span * (name === "Bushy" ? 1.06 : 0.994), 0.153],
    [drift * 0.36, -d * 0.76, 0.164, span * (long ? 0.812 : 0.67), 0.115],
    [drift, -d, 0.195, 0.003, 0.003],
  ]);
  cowl.scale.z = Math.max(0.8, forward / 0.218);
  const tipZ = forward + 0.035;
  if (name === "Braided") {
    const count = u + 1;
    // Sweep the sides inward towards the woven section.
    for (const sign of signs) {
      const tuck = lock(
        sign < 0 ? c : lit,
        [
          [0.439, 0.084, -0.128, 0.001],
          [0.381, 0.022, -0.054, 0.083],
          [0.264, -0.078, 0, 0.104],
          [0.103, -0.157, 0.035, 0.08],
          [0.008, -0.219, 0.041, 0.001],
        ],
        0,
        -0.062,
        forward - 0.005,
      );
      tuck.scale.x = sign;
    }
    for (let j = 0; j < count; j++) {
      const x = (j - (count - 1) / 2) * (0.648 / count);
      const r = [0.239, 0.16, 0.117][u];
      const len = [0.5, 0.519, 0.485][u] - (Math.abs(x) > 0.19 ? 0.081 : 0);
      const plait = group(g);
      braid(j % 2 ? lit : c, x, -0.14, forward + 0.062, r, len, v);
      tress(plait, -len - 0.6 * r, 0.32 * clearance, 8.5 + j + 2 * Math.abs(x), 0.16, [
        x,
        -0.14,
        forward + 0.062,
      ]);
      attach(g);
    }
    return;
  }
  if (name === "Mechanical") {
    g.userData.surface = "metal";
    for (let j = -2; j <= 2; j++) {
      const strand = group(g);
      const x = 0.142 * j,
        l = 0.452 - 0.048 * Math.abs(j);
      if (u === 0) {
        rod(ink, x, -0.168 - l * 0.5, forward, 0.056, l);
        rod(j % 2 ? c : silver, x, -0.168 - l * 0.24, forward, 0.071, l * 0.58);
      } else if (u === 1) {
        const cable = lock(
          j % 2 ? lit : c,
          [
            [0, 0, 0, 0.001],
            [0, -0.09, 0.037, 0.064],
            [0.037, -0.23, 0.062, 0.05],
            [-0.017, -0.37, 0.02, 0.054],
            [0, -0.47, 0, 0.003],
          ],
          x,
          -0.111,
          forward,
        );
        cable.scale.y = l / 0.396;
      } else gem(c, x, -0.168 - l * 0.41, forward, 0.102, l * 0.79, 0.121);
      const y = -0.16 - l;
      if (v === 0) rod(gold, x, y, forward, 0.073, 0.101);
      else if (v === 1) gem("#62faff", x, y, forward, 0.072, 0.088, 0.085);
      else rod(silver, x, y, forward, 0.083, 0.19, 0).rotateZ(Math.PI);
      flex(strand, {
        pivot: [x, -0.16, forward],
        axis: "y",
        length: -l,
        strength: (u === 1 ? 0.17 : 0.065) * clearance,
        rate: (u === 1 ? 11 : 16) + j * 0.48,
        wind: 0,
        mode: u === 1 ? "bend" : "swing",
      });
      attach(g);
    }
    return;
  }
  if (goatee && u === 2) {
    braid(c, 0, -0.056, forward, 0.156, 0.364, v);
    tress(g, -0.46, 0.23 * clearance, 11, 0.15, [0, -0.056, forward]);
    return;
  }
  // A tied goatee moves as one tuft. Elsewhere, the hidden underlayer
  // carries the bulk of the beard and each outer lock trails it slightly.
  const bulk = name === "Wizard" ? 0.245 : name === "Bushy" ? 0.165 : narrow ? 0.15 : 0.095;
  const rate = name === "Wizard" ? 10 : goatee ? 14 : 17;
  if (goatee) tress(g, -length, bulk * clearance, rate, 0.15);
  else if (!long) tress(cowl, -length, bulk * clearance, rate, 0.16);
  const count =
    name === "Forked" ? 2 + u : name === "Spectral" ? 5 : tiny ? (u === 2 ? 2 : 1) : goatee ? 3 : 7;
  for (let i = 0; i < count; i++) {
    const tuft = goatee ? g : group(g);
    const t = count === 1 ? 0 : (2 * i) / (count - 1) - 1;
    const x = t * span * (name === "Forked" ? 0.422 : 0.836);
    const fork = name === "Forked" || (tiny && u === 2);
    const wisps = name === "Spectral";
    const wind = name === "Wizard" && u === 2;
    const cut = name === "Short";
    const lobes = name === "Bushy";
    const width = narrow
      ? count === 1
        ? 0.105
        : span * 0.48
      : fork
        ? 0.251 - 0.04 * u
        : wisps
          ? 0.105
          : 0.119;
    const h =
      length * (fork ? 0.996 - 0.159 * Math.abs(t) : 1 - 0.44 * t * t) +
      (lobes ? 0.065 * Math.cos(i * 3.21) : 0) +
      (cut && u === 2 ? 0.07 * Math.cos(i * Math.PI) : 0);
    const spread = fork
      ? t * 0.124
      : lobes && u === 1
        ? Math.sign(t) * 0.13
        : wisps && u === 2
          ? t * 0.22
          : -x * (cut ? 0.18 : 0.62);
    const wave = wind ? 0.127 : cut && u === 1 ? 0.079 : wisps ? 0.074 : Math.sin(i * 1.2) * 0.038;
    const endX = spread + drift;
    const lockColor = i % 3 === 1 ? lit : i % 3 === 0 ? shade(c, 0.85) : c;
    const split = v === 1 && (fork || tiny);
    const frost = v === 2 && (fork || tiny);
    const tooth = (name === "Short" && u === 0) || (goatee && u === 1) || (tiny && u === 1);
    const path: Knot[] = [
      [0, 0.027, -0.139, 0.003],
      [0, -h * 0.12, -0.088, width * 0.88],
      [wave + spread * 0.25, -h * 0.46, -0.024, width * (tooth ? 1.1 : 1)],
      [-wave + endX * 0.71, -h * 0.81, 0.022, width * (tooth ? 0.91 : 0.611)],
      [endX, -h, 0.064, 0.001],
    ];
    const flow = lock(lockColor, path, x, 0, tipZ - 0.094 * t * t);
    flow.scale.z = 1 + 0.43 * Math.max(0, forward - 0.194);
    if (split || frost) {
      const o = lock(
        frost ? cream : lit,
        [
          [0, 0, 0, 0.002],
          [0.011, -0.065, 0.028, 0.049],
          [split ? 0.093 : 0.014, -0.18, 0.047, 0.002],
        ],
        x + endX * 0.71,
        -h * 0.74,
        tipZ - 0.094 * t * t + 0.032,
      );
      o.scale.y = h / 0.58;
    }
    if (wisps && v !== 0 && i % 2 === 0) {
      if (v === 1) gem("#84e7ff", x + endX, -h, tipZ + 0.073 - 0.094 * t * t, 0.041, 0.119, 0.049);
      else star(cream, x + endX, -h, tipZ + 0.073 - 0.094 * t * t, 0.074);
    }
    if (!narrow && !wisps && !fork && (i === 1 || i === 5))
      ornament(v, x + endX * 0.4 - wave * 0.3, -h * 0.621, tipZ - 0.094 * t * t, width * 1.11);
    if (!goatee) {
      const sway = wisps ? 0.39 : fork && !tiny ? 0.28 : bulk * (0.68 + (0.43 * h) / length);
      const response = wisps ? 7.2 + t * 2 : fork && !tiny ? 10 + t * 2 : rate + t * 1.35;
      tress(tuft, -h, sway * clearance, response, wisps ? 0.88 : 0.22, [x, 0, tipZ - 0.094 * t * t]);
      attach(g);
    }
  }
  if (goatee) clasp(v, 0, -0.319, tipZ, 0.119);
}

export function mustache(k: Kit) {
  const { a, item, root, group, attach } = tools(k);
  const { lock } = sculpt(k);
  const u = variant(a, "mustache", 0),
    v = variant(a, "mustache", 1);
  const mask = a.face === 8;
  const layered = a.beard && ![1, 9, 10].includes(a.beard);

  const base = faceDepth(k, 0, -0.117);
  const { g, c, name } = item(
    "mustache",
    root,
    0,
    mask ? -0.113 : a.glasses ? -0.165 : -0.136,
    mask ? 1.062 : Math.max(base + (layered ? 0.262 : 0.067), neckline(k) + (layered ? 0.166 : 0.079)),
  );
  g.userData.surface = "hair";
  const style = a.mustache;
  const curled = [1, 4, 7].includes(style);
  const pencil = style === 5,
    walrus = style === 3;
  g.scale.setScalar(0.796 + size(a, "mustache") * 0.204);
  const width = pencil ? 0.045 : walrus ? 0.135 : style === 7 ? 0.123 : 0.1;
  for (const s of signs) {
    const wing = group(g);
    const bend = curled && (u === 1 || (u === 0 && name === "Curled"));
    const end = style === 6 ? -0.308 : walrus ? -0.175 : curled ? (style === 7 ? 0.194 : 0.102) : -0.079;
    const x = curled ? (style === 7 ? 0.611 : 0.541) : 0.432;
    const drop = u === 2 ? (curled ? 0.087 : 0.097 * s) : u === 1 && curled ? 0.063 : 0;
    const fork = v === 1;
    const t = u === 1 && !curled ? 0.057 : 0;
    const path: Knot[] = [
      [t, -0.034, layered ? -0.148 : -0.186, 0.002],
      [0.073 + t, 0.006, -0.03, width * 0.69],
      [0.174, 0.009, 0, width],
      [0.31, -0.032 + drop * 0.3, -0.022, width * (walrus ? 0.94 : 0.694)],
      [x * 0.83, end * 0.38 + drop * 0.6, -0.062, width * 0.51],
      [x, end + drop, -0.092, bend ? width * 0.35 : v === 2 && !curled ? width * 0.45 : 0.002],
    ];
    if (bend)
      path.push(
        [x - 0.079, end + drop + 0.062, -0.083, width * 0.31],
        [x - 0.138, end + drop - 0.014, -0.063, 0.022],
        [x - 0.093, end + drop - 0.042, -0.058, 0.002],
      );
    if (v === 2 && !curled) path.push([x + 0.007, end + drop - 0.014, -0.09, 0.002]);
    const main = lock(c, path);
    main.scale.x = s;
    main.rotation.z = s * (a.curl - 50) * 0.002;
    if (!layered && !mask && !a.wear) {
      main.scale.z = Math.min(2.1, Math.max(1, (base - faceDepth(k, x, -0.106)) / 0.091));
    }
    if (fork || (v === 2 && curled)) {
      const branch = lock(fork ? shade(c, 0.824) : cream, [
        [0.206, 0.003, 0, 0.001],
        [0.317, -0.039, -0.001, width * 0.55],
        [x * 0.817, end * 0.32 + drop * 0.53 - (fork ? 0.078 : 0), -0.036, width * 0.348],
        [x * (fork ? 0.96 : 1), end + drop - (fork ? 0.115 : 0.017), -0.061, 0.001],
      ]);
      branch.scale.x = s;
      branch.scale.z = main.scale.z;
      branch.rotation.z = main.rotation.z;
    }
    const clearance = a.glasses || mask ? 0.48 : layered ? 0.72 : 1;
    flex(wing, {
      pivot: [s * 0.159, 0, 0],
      axis: "x",
      length: s * (x - 0.159),
      strength: (curled ? 0.24 : walrus || style === 6 ? 0.17 : pencil ? 0.047 : 0.085) * clearance,
      rate: (walrus ? 12 : curled ? 16 : 20) + s,
      wind: curled ? 0.19 : 0.09,
      mode: "bend",
    });
    attach(g);
  }
}

// Surface depth at an attachment point, in the same normalized local space
// as the torso profile. Markings and narrow hairlines use the actual cheek.
export function faceDepth({ a, side, top }: Kit, x: number, y: number) {
  if (a.body === 1) return 0.491;
  if (a.body === 3) return 0.531;
  const t = (y - 0.05) / (top - 0.05),
    q = t * t;
  const shift = a.body === 0 ? -0.25 * q : a.body === 2 ? 0.36 * q : 0;
  const scale =
    a.body === 6
      ? 1 - 0.4 * t
      : a.body === 7
        ? 1 - 0.21 * t + 0.4 * q
        : a.body === 8
          ? 1 + 0.49 * q
          : a.body === 9
            ? 0.81 + 0.89 * q
            : 1 + (a.body === 0 ? 0.19 : a.body === 5 ? 0.37 : 0.05) * q;
  const xn =
    (x / side / (1 + t * (proportion(a, "taper") - 1)) - shift) / (scale * (a.body === 2 ? 1 - 0.19 * t : 1));
  return 0.62 * scale * Math.sqrt(Math.max(0.015, 1 - xn * xn - q));
}
