import { BufferGeometry, Color, ExtrudeGeometry, Float32BufferAttribute, Shape } from "three";
import { cream, gold, ink, wood, tools, type Kit } from "./kit";
import { variant } from "./variants";
import { clothingChoices } from "./clothing-choices";
import { proportion, type Slot, options } from "./catalog";
type Point = [number, number, number];
type Line = [number, number][];
export function tailor(k: Kit) {
  const { a, low, shape, part, ball, box, star, gem, rod, hoop } = tools(k);
  function style(slot: Slot) {
    const name = options[slot][a[slot]];
    const u = variant(a, slot, 0),
      v = variant(a, slot, 1);
    const pair = clothingChoices[slot]![name];
    return { u, v, first: pair[0][u + 1], second: pair[1][v + 1] };
  }
  function plate(
    c: string,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    points: Line,
    depth = 0.032,
  ) {
    const geo = shape("patch:" + JSON.stringify(points), () => {
      const outline = new Shape();
      points.forEach(([x, y], i) => (i ? outline.lineTo(x, y) : outline.moveTo(x, y)));
      outline.closePath();
      return new ExtrudeGeometry(outline, {
        depth: 0.8,
        bevelEnabled: true,
        bevelSegments: low ? 1 : 3,
        bevelSize: 0.038,
        bevelThickness: 0.1,
      });
    });
    return part(geo, c, x, y, z, w, h, depth);
  }
  // U follows the circumference and V follows the vertical grain. Meshes fitted
  // to the player's exact taper are owned by the rig, never the shared cache.
  function fabric(
    c: string,
    n: number,
    m: number,
    point: (u: number, v: number) => Point,
    material = "cloth",
  ) {
    const p: number[] = [],
      idx: number[] = [],
      uv: number[] = [];
    for (let j = 0; j <= m; j++)
      for (let i = 0; i <= n; i++) {
        p.push(...point(i / n, j / m));
        uv.push(i / n, j / m);
        const l = j * (n + 1) + i;
        if (i < n && j < m) idx.push(l, l + 1, l + n + 1, l + n + 1, l + 1, l + n + 2);
      }
    const geo = new BufferGeometry();
    geo.setAttribute("position", new Float32BufferAttribute(p, 3));
    geo.setAttribute("uv", new Float32BufferAttribute(uv, 2));
    geo.setIndex(idx);
    geo.computeVertexNormals();
    const mesh = part(geo, c, 0, 0, 0, 1, 1, 1);
    mesh.userData.tailored = true;
    mesh.userData.surface = material;
    return mesh;
  }
  function mark(kind: string, x: number, y: number, z: number, r: number, c = gold) {
    const plaque = (p: Line, w = 1, h = 1) => plate(c, x, y, z, r * w, r * h, p, r * 0.33);
    const disk = (c: string, scale = 1) => ball(c, x, y, z, r * scale, r * scale, r * 0.3);
    switch (kind) {
      case "Lightning":
      case "Bolt":
      case "Flame":
        plaque([
          [0.11, 1],
          [-0.84, -0.2],
          [-0.1, -0.1],
          [-0.4, -1],
          [0.87, 0.3],
          [0.15, 0.22],
          [0.63, 1],
        ]);
        break;
      case "Summit":
        plaque([
          [-1, -0.65],
          [-0.25, 0.78],
          [0, 0.22],
          [0.33, 0.58],
          [1, -0.65],
        ]);
        break;
      case "Shield":
        plaque([
          [-0.87, 0.69],
          [0, 1],
          [0.87, 0.69],
          [0.69, -0.44],
          [0, -1],
          [-0.69, -0.44],
        ]);
        star(ink, x, y, z + r * 0.32, r * 0.57);
        break;
      case "Thorn rose":
      case "Heart":
      case "Rose":
      case "Blossoms":
        if (kind === "Heart")
          plaque(
            [
              [0, -0.92],
              [-0.93, 0.12],
              [-0.88, 0.62],
              [-0.41, 0.86],
              [0, 0.54],
              [0.41, 0.86],
              [0.88, 0.62],
              [0.93, 0.12],
            ],
            1,
            1,
          );
        else {
          star("#e25349", x, y, z, r, 8);
          disk(gold, 0.44);
        }
        break;
      case "Comet":
      case "Feather":
      case "Lucky feather":
      case "Kingfisher":
      case "Wings":
      case "Flying star":
        for (const s of [-1, 1])
          plate(c, x, y, z, r * s, r, [
            [0, 0.1],
            [1.28, 0.78],
            [1.05, 0.28],
            [0.75, 0.2],
            [0.94, 0.09],
            [0.6, -0.28],
            [0.33, -0.32],
            [0.16, -0.62],
            [0, -0.5],
          ]);
        gem(cream, x, y, z + 0.022, r * 0.29, r * 0.69, r * 0.25);
        break;
      case "Ring":
      case "Hoops":
      case "Oval":
      case "Horseshoe":
        hoop(c, x, y, z, r * 0.81);
        break;
      case "Compass":
      case "Dial":
      case "Gauge":
      case "Watch":
      case "Analog":
      case "Eye":
        disk(cream);
        hoop(c, x, y, z, r);
        gem(ink, x, y, z + r * 0.35, r * 0.21, r * 0.8, r * 0.12).rotateZ(0.54);
        break;
      case "Skull":
        disk(cream);
        box(cream, x, y - r * 0.76, z, r * 1.14, r * 0.83, r * 0.4);
        for (const s of [-1, 1]) ball(ink, x + r * 0.4 * s, y, z + r * 0.25, r * 0.32, r * 0.35, r * 0.116);
        break;
      case "Potion":
      case "Bell":
        disk(kind === "Bell" ? gold : "#5edfd4", 0.77);
        box(wood, x, y + r * 0.68, z, r * 0.65, r * 0.56, r * 0.57);
        box(ink, x, y - r * 0.39, z + r * 0.19, r * 0.92, r * 0.19, r * 0.17);
        break;
      case "Lucky knot":
      case "Bow":
      case "Butterfly":
      case "Ribbon":
      case "Bowed":
        for (const s of [-1, 1])
          plate(c, x, y, z, r * s, r, [
            [0, 0.21],
            [0.91, 0.83],
            [1.12, 0.5],
            [1, -0.74],
            [0, -0.25],
          ]);
        disk("#df4941", 0.38);
        break;
      case "Moonstone":
      case "Gem":
      case "Blood gem":
      case "Amethyst":
      case "Crystal":
      case "Crystals":
        gem(
          kind === "Blood gem" ? "#ed363a" : kind === "Amethyst" ? "#9058f8" : "#7bfaf2",
          x,
          y,
          z,
          r * 0.85,
          r * 1.12,
          r * 0.46,
        );
        break;
      case "Studs":
      case "Studded":
      case "Spikes":
      case "Spines":
      case "Fang":
      case "Fangs":
      case "Little horns":
        for (let i = -1; i <= 1; i++)
          gem(
            c,
            x + i * r * 0.7,
            y,
            z,
            r * 0.33,
            r * (kind === "Studs" || kind === "Studded" ? 0.37 : 0.86),
            r * 0.51,
          );
        break;
      case "Scales":
        for (let i = -1; i <= 1; i++)
          ball(c, x + i * r * 0.65, y + r * 0.22 * Math.abs(i), z, r * 0.42, r * 0.54, r * 0.29);
        break;
      default:
        star(c, x, y, z, r, kind === "Gear" || kind === "Turbine" ? 10 : 5);
        break;
    }
  }
  return { ...tools(k), style, plate, mark, fabric };
}
export function shade(c: string, amount = 0.53) {
  return "#" + new Color(c).multiplyScalar(amount).getHexString();
}

// Elliptical and rounded-rectangle sections match the underlying body profile.
// The extra ease over the hips keeps the lower edge clear of the leg sockets.
export function section(k: Kit, y: number, pad: number) {
  const { a, side, top } = k,
    f = (y - 0.05) / (top - 0.05),
    t = f * f,
    b = a.body;
  const flat = b === 3 || b === 1;
  const curve =
    b === 6
      ? 1 - f * 0.4
      : b === 7
        ? 1 - f * 0.21 + 0.4 * t
        : b === 8
          ? 1 + 0.49 * t
          : b === 9
            ? 0.81 + 0.89 * t
            : 1 + (b === 0 ? 0.19 : b === 5 ? 0.37 : 0.05) * t;
  const taper = 1 + (proportion(a, "taper") - 1) * (flat ? y - 0.05 : f);
  const radial = Math.sqrt(Math.max(0.01, 1 - t)) * curve;
  const width = side * Math.max(0.86, flat ? 1 : radial * (b === 2 ? 1 - 0.19 * f : 1)) * taper + pad;
  const depth = flat ? 0.546 + pad : 0.62 * Math.max(0.865, radial) + pad;
  const center = side * (b === 0 ? -0.25 : b === 2 ? 0.36 : 0) * Math.min(0.64, t) * taper;
  const exponent = flat ? 7 : 2;
  return { center, width, depth, exponent };
}
export function surface(k: Kit, y: number, t: number, pad: number): Point {
  const { center, width, depth, exponent } = section(k, y, pad);
  const x = Math.sin(t),
    z = Math.cos(t);
  const mult = (Math.abs(x) ** exponent + Math.abs(z) ** exponent) ** (-1 / exponent);
  return [center + x * width * mult, y, z * depth * mult];
}
