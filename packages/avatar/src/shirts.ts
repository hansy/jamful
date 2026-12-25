import { flex } from "./physics";
import { cream, gold, silver, ink, wood, type Kit } from "./kit";
import { tailor, surface, shade } from "./tailoring";
import { size } from "./catalog";
const sides = [-1, 1];
export function tailoredShirt(k: Kit) {
  const { a, low, item, style, mark, box, ball, star, hoop, plate, fabric } = tailor(k);
  const { g, c, name } = item("shirt", k.root);
  g.scale.set(1, 1, 1);
  const { first, second, u, v } = style("shirt");
  const metal = ["Plate", "Chainmail", "Bone armor"].includes(name);
  const material = metal ? "metal" : name === "Jacket" || name === "Harness" ? "leather" : "cloth";
  g.userData.surface = material;
  const dark = shade(c, 0.4);
  const floor = -0.743 - (size(a, "shirt") - 1) * 0.24,
    neck = a.beard ? -0.205 : -0.137;
  const trim = metal ? gold : cream;
  const n = low ? 36 : 80;
  // The body shell, bindings and embroidered trim must move together at the hem.
  const drape: Record<string, number> = {
    Robe: 0.131,
    Poncho: 0.192,
    Apron: 0.111,
    Kimono: 0.122,
    Jacket: 0.062,
    Raincoat: 0.085,
    Chainmail: 0.046,
    Tunic: 0.103,
    Cardigan: 0.083,
    Flannel: 0.084,
    Sailor: 0.084,
  };
  if (drape[name]) {
    const pivot = a.waist ? -0.624 : -0.451;
    flex(g, {
      pivot: [0, pivot, 0],
      axis: "y",
      length: floor - pivot,
      strength: drape[name],
      wind: metal ? 0.063 : 0.31,
      rate: metal ? 17 : 12,
      mode: "bend",
    });
  }
  // Folded hems, quilted channels and eased vertical seams share one pattern.
  function shell(t: number, q: number, offset = 0) {
    const y =
      floor +
      q * (neck - floor) +
      (1 - q) ** 4 *
        (name === "Poncho"
          ? [-0.046 * Math.cos(t * 3), -0.107 * Math.abs(Math.sin(t * 2)), 0.085 * Math.sin(t * 13)][u]
          : 0.018 * Math.cos(t * 4));
    const seam = 0.009 * Math.cos(12 * t) * Math.sin(q * Math.PI);
    const puff =
      name === "Puffer" ? 0.064 * Math.abs(Math.sin(Math.PI * (u === 0 ? q * 3 : u === 1 ? q * 3 + t * 2 : t * 5))) : 0;
    return surface(
      k,
      y,
      t,
      0.052 + offset + seam + puff + 0.016 * Math.sin(q * Math.PI) + (name === "Poncho" ? 0.11 * (1 - q) : 0),
    );
  }
  const panel = (paint: string, start: number, end: number, inset: number, shift = 0, span = Math.PI, center = 0) => {
    const count = Math.max(2, Math.ceil((n * span) / Math.PI));
    fabric(
      paint,
      count,
      Math.max(2, Math.ceil((end - start) * (low ? 8 : 21))),
      (i, j) => shell(center + (2 * i - 1) * span + j * shift, start + j * (end - start), inset),
      material,
    );
  };
  panel(c, 0, 1, 0);
  for (const q of [0, 1]) {
    const edge = q ? 1 : 0;
    fabric(
      dark,
      n,
      4,
      (i, j) =>
        shell((2 * i - 1) * Math.PI, edge + (q ? 1 : -1) * 0.026 * Math.sin(j * Math.PI), -0.084 * (q ? j : 1 - j)),
      material,
    );
  }
  panel(dark, 0, 0.061, 0.007);
  panel(dark, 0.94, 1, 0.007);
  panel(trim, 0.068, 0.098, 0.01);
  const stripe = (t: number, w = 0.065, paint = cream, tilt = 0) => panel(paint, 0.02, 0.98, 0.015, tilt, w, t);
  const pos = (t: number, q: number, d = 0.021) => shell(t, q, d);
  const emblem = (label: string, t = 0, q = 0.54, r = 0.123, color = gold) => {
    const [x, y, z] = pos(t, q, 0.045);
    mark(label, x, y, z, r, color);
  };
  function lace(kind: string) {
    if (kind === "Zipper" || kind === "Zip front" || kind === "Half zip") {
      panel(ink, kind === "Half zip" ? 0.44 : 0, 1, 0.014, 0, 0.04);
      const [x, y, z] = pos(0, 0.815, 0.042);
      box(gold, x, y, z, 0.058, 0.112, 0.024);
      return;
    }
    if (kind === "Brass snaps" || kind === "Straight") {
      stripe(0, 0.073, dark);
      for (let j = 0; j < 3; j++) ball(gold, ...pos(0, 0.27 + j * 0.265, 0.034), 0.031, 0.031, 0.024);
      return;
    }
    for (const s of sides)
      for (let j = 0; j < 3; j++)
        panel(cream, 0.16 + j * 0.22, 0.36 + j * 0.22, 0.019 + (s + 1) * 0.009, s * 0.27, 0.026, -s * 0.135);
    if (kind === "Bowed") emblem("Bow", 0, 0.85, 0.1);
  }
  function pockets(t: number) {
    for (const s of sides) {
      const p = s * 0.49;
      panel(dark, 0.19, 0.61, 0.019, 0, 0.188, p);
      if (t === 0) panel(c, 0.43, 0.59, 0.038, 0, 0.183, p);
      if (t === 1) panel(wood, 0.16, 0.46, 0.058, 0, 0.194, p);
      if (t === 2) panel(cream, 0.26, 0.56, 0.033, s * 0.23, 0.037, p - s * 0.12);
      else ball(gold, ...pos(p, 0.476, 0.06), 0.029, 0.03, 0.027);
    }
  }
  function neckline(t: number) {
    if (!t) panel(trim, 0.81, 0.98, 0.022);
    else if (t === 1) for (const s of sides) panel(trim, 0.46, 0.99, 0.022, s * 0.346, 0.1, s * 0.056);
    else {
      stripe(-0.42, 0.089, trim, 0.87);
      panel(dark, 0.26, 0.37, 0.027);
    }
  }
  function border(t: number) {
    if (!t) panel(trim, 0.139, 0.179, 0.013);
    else
      for (let j = -4; j <= 4; j++)
        if (t === 1) star(gold, ...pos(j * 0.246, 0.173, 0.027), 0.053, 4);
        else
          for (const s of sides)
            panel(trim, 0.086, 0.24, 0.016 + (s + 1) * 0.005, 0.161 * s, 0.019, j * 0.217 - s * 0.08);
  }
  function ribs(i: number) {
    for (let j = 0; j < 3; j++)
      for (const s of sides) {
        if (i === 0) panel(silver, 0.19 + j * 0.226, 0.356 + j * 0.226, 0.032, s * 0.062, 0.38, s * (0.45 - j * 0.039));
        else if (i === 1) panel(gold, 0.21, 0.91, 0.027 + j * 0.004, s * (0.26 + 0.183 * j), 0.034, s * 0.06);
        else
          for (let m = 0; m < 3; m++)
            plate(silver, ...pos(s * (m + 0.45) * 0.245, 0.27 + j * 0.211, 0.043), 0.088, 0.08, [
              [-1, 0.7],
              [1, 0.7],
              [0.84, -0.3],
              [0, -1],
              [-0.84, -0.3],
            ]);
      }
  }
  function arrow(i: number) {
    if (!i) {
      for (const s of sides) stripe(s * 0.584, 0.087);
    } else if (i === 1)
      for (const s of sides)
        for (let j = 0; j < 6; j++) panel(cream, j / 6, (j + 1) / 6, 0.019, 0, 0.084, s * (0.48 + (j % 2) * 0.151));
    else for (const s of sides) panel(cream, 0.235, 0.934, 0.017, s * 0.835, 0.145, s * 0.13);
  }
  function tie(kind: string) {
    neckline(1);
    if (kind === "Bow") emblem("Bow", 0, 0.779, 0.139, ink);
    else if (kind === "Cravat" || kind === "Ascot")
      for (let j = 0; j < 3; j++)
        panel(cream, 0.51 + j * 0.113, 0.622 + j * 0.113, 0.046 + j * 0.009, 0, 0.114 + j * 0.023);
    else if (kind === "Bolo") {
      for (const s of sides) stripe(0.064 * s, 0.016, wood);
      emblem("Moonstone", 0, 0.72, 0.064);
    } else
      plate("#b62d45", ...pos(0, 0.59, 0.041), 0.07, 0.19, [
        [-0.67, 1],
        [0.67, 1],
        [1, -0.65],
        [0, -1],
        [-1, -0.65],
      ]);
  }
  switch (name) {
    case "Overalls":
      for (const s of sides) panel(wood, 0.54, 1, 0.021, u === 1 ? -0.68 * s : 0.069 * s, 0.078, 0.37 * s);
      if (u !== 1) {
        panel(u === 2 ? "#de6447" : dark, 0.26, 0.56, 0.03, 0, 0.273, u === 2 ? 0.52 : 0);
        panel(cream, 0.516, 0.555, 0.037, 0, 0.27, u === 2 ? 0.52 : 0);
      }
      lace(second);
      break;
    case "Plate":
      ribs(u);
      emblem(second, 0, 0.51, 0.164);
      break;
    case "Hoodie":
      if (!u) {
        panel(dark, 0.114, 0.476, 0.021, 0, 0.46);
        for (const s of sides) panel(c, 0.13, 0.48, 0.032, -0.135 * s, 0.046, s * 0.424);
      } else lace(first);
      for (const s of sides) {
        const t = s * 0.202;
        const cord = tailor(k).group(g);
        flex(cord, {
          pivot: pos(t - s * 0.057, 0.987, 0.044),
          axis: "y",
          length: -0.286,
          strength: a.wear || a.beard ? 0.073 : 0.181,
          rate: 14 + s,
          wind: 0.23,
          mode: "bend",
        });
        panel(cream, 0.55, 0.987, 0.044, -s * 0.057, 0.021, t);
        const [x, y, z] = pos(t, 0.549, 0.052);
        if (!v) box(gold, x, y, z, 0.04, 0.077, 0.03);
        else if (v === 1) ball(wood, x, y, z, 0.069, 0.047, 0.037);
        else for (let j = -1; j <= 1; j++) box(gold, x + j * 0.036, y - 0.041, z, 0.02, 0.113, 0.034).rotateZ(j * 0.34);
        k.attach(g);
      }
      break;
    case "Varsity":
      lace(second);
      emblem(["Kingfisher", "Lightning", "Summit"][u], -0.437, 0.64);
      break;
    case "Robe":
      neckline(1);
      border(v);
      for (const s of sides) {
        const [x, y, z] = pos(s * 0.615, 0.543, 0.039);
        if (u === 0)
          for (let i = 0; i < 3; i++) star(gold, x + 0.074 * (i - 1), y + 0.055 * Math.sin(i * 3.8), z, 0.046, 4);
        else if (u === 1) {
          ball(gold, x, y, z, 0.099, 0.099, 0.021);
          ball(dark, x + 0.043, y + 0.015, z + 0.013, 0.08, 0.082, 0.02);
        } else {
          hoop(gold, x, y, z, 0.094);
          star(gold, x, y, z, 0.066, 6);
        }
      }
      break;
    case "Suit":
      neckline(u);
      if (v === 0)
        plate("#a9233e", ...pos(0, 0.577, 0.048), 0.078, 0.183, [
          [-0.56, 1],
          [0.56, 1],
          [1, -0.61],
          [0, -1],
          [-1, -0.61],
        ]);
      else if (v === 1) emblem("Bow", 0, 0.71, 0.14);
      else panel(cream, 0.56, 0.82, 0.043, 0.11, 0.13);
      break;
    case "Jersey":
      if (v === 0) for (const s of sides) stripe(0.72 * s, 0.104);
      else if (v === 1) stripe(-0.8, 0.106, cream, 1.34);
      else arrow(1);
      for (const t of u === 2 ? [-0.12, 0.12] : [0]) {
        panel(cream, 0.25, 0.764, 0.034, u === 1 ? 0.16 : 0, 0.052, t);
        panel(cream, 0.716, 0.792, 0.039, 0, u === 1 ? 0.163 : 0.075, t + (u === 1 ? 0.032 : -0.037));
      }
      break;
    case "Apron":
      pockets(u);
      if (v === 0) {
        for (const s of [-1, 0, 1]) ball(cream, ...pos(s * 0.09, 0.79, 0.03), 0.071, 0.06, 0.049);
        panel(cream, 0.58, 0.75, 0.031, 0, 0.16);
      } else if (v === 1) emblem("Rose", 0, 0.737, 0.1);
      else {
        panel(wood, 0.41, 0.808, 0.029, 0, 0.035);
        panel(silver, 0.729, 0.844, 0.035, 0, 0.16);
      }
      break;
    case "Puffer":
      lace(second);
      break;
    case "Poncho":
      border(v);
      break;
    case "Stripes":
      if (!u) for (let i = 1; i < 4; i++) panel(trim, i * 0.228, i * 0.228 + 0.085, 0.013);
      else for (let i = -6; i <= 6; i++) stripe(i * 0.478, 0.094, u === 2 ? ink : cream, u === 1 ? 0.394 : 0);
      emblem(second, -0.446, 0.643, 0.126, gold);
      break;
    case "Jacket":
      pockets(u);
      lace(second);
      break;
    case "Tunic":
      neckline(u);
      border(v);
      break;
    case "Racing suit":
      arrow(u);
      emblem(second, 0, 0.528, 0.13);
      break;
    case "Space suit":
      for (const s of sides)
        if (v === 2) {
          for (let i = 0; i < 6; i++)
            ball(silver, ...pos(s * (0.39 + 0.23 * Math.sin(i * 0.56)), 0.23 + i * 0.119, 0.035), 0.047, 0.046, 0.039);
        } else stripe(s * 0.477, 0.073, v === 1 ? ink : cream, v === 1 ? s * 0.328 : 0);
      panel(ink, 0.28, 0.76, 0.036, 0, 0.38);
      if (u === 0)
        for (let j = -1; j <= 1; j++)
          ball([gold, "#56daa1", cream][j + 1], ...pos(j * 0.192, 0.52, 0.075), 0.051, 0.051, 0.038);
      else if (u === 1)
        for (let j = -3; j <= 3; j++)
          box("#67f3d7", ...pos(j * 0.084, 0.514, 0.054), 0.029, 0.085 + 0.063 * Math.sin(j), 0.035);
      else for (const s of sides) emblem("Gauge", s * 0.17, 0.54, 0.09);
      break;
    case "Flannel":
      for (let j = -4; j <= 4; j++) stripe(j * 0.384, [0.094, 0.045, 0.019][u], ink);
      for (let i = 0; i < 3; i++) {
        panel(dark, 0.14 + i * 0.29, 0.14 + i * 0.29 + [0.112, 0.065, 0.032][u], 0.021);
        if (u === 1) panel(cream, 0.228 + i * 0.29, 0.254 + i * 0.29, 0.029);
      }
      lace(second);
      break;
    case "Vest":
      pockets(u);
      neckline(v);
      break;
    case "Kimono":
      neckline(2);
      panel(gold, 0.234, 0.42, 0.049);
      if (u === 0) emblem("Bow", 0, 0.31, 0.114, ink);
      else if (u === 1) panel(wood, 0.221, 0.421, 0.073, 0, 0.19);
      else {
        for (const s of sides) panel(wood, 0.064, 0.341, 0.073, -s * 0.179, 0.049, s * 0.19);
      }
      for (const s of sides) {
        if (v === 1) {
          for (let j = 0; j < 3; j++)
            panel(cream, 0.565 + j * 0.09, 0.601 + j * 0.09, 0.028, s * 0.195, 0.18, s * 0.525);
        } else emblem(v ? "North star" : "Rose", s * 0.667, 0.708, 0.088, cream);
      }
      break;
    case "Cable knit":
      for (let i = -4; i <= 4; i++)
        for (let j = 0; j < 3; j++) {
          const t = i * 0.235,
            q = 0.152 + j * 0.245;
          if (u === 2) star(cream, ...pos(t, q + 0.109, 0.03), 0.061, 4);
          else
            for (const s of sides)
              panel(
                trim,
                q,
                q + 0.205,
                0.014 + s * 0.005,
                (u === 0 ? 0.082 : 0.145) * s,
                0.025,
                t - (u === 0 ? 0 : 0.073) * s,
              );
        }
      neckline(v);
      break;
    case "Tuxedo":
      tie(first);
      emblem(second, -0.52, 0.665, 0.084);
      break;
    case "Chainmail":
      for (let j = 0; j < 3; j++)
        for (let i = -4; i <= 4; i++) {
          const p = pos(i * 0.213, 0.237 + j * 0.234, 0.036);
          if (!u) hoop(silver, ...p, 0.067);
          else if (u === 1)
            plate(silver, ...p, 0.074, 0.073, [
              [-1, 1],
              [1, 1],
              [0.76, -0.56],
              [0, -1],
              [-0.76, -0.56],
            ]);
          else ball(silver, ...p, 0.041, 0.041, 0.041);
        }
      emblem(second, 0, 0.496, 0.138);
      break;
    case "Raincoat":
      lace(first);
      if (!v) for (let j = 0; j < 2; j++) panel(cream, 0.25 + j * 0.18, 0.33 + j * 0.18, 0.026);
      else if (v === 1) arrow(2);
      else for (let i = -4; i <= 4; i++) ball(cream, ...pos(i * 0.221, 0.46, 0.03), 0.037, 0.037, 0.034);
      break;
    case "Corset":
      lace(first);
      for (const s of sides) {
        stripe(s * 0.377, v === 0 ? 0.072 : 0.037, v === 1 ? gold : ink);
        if (v === 2) for (let i = 0; i < 3; i++) emblem("Rose", s * 0.39, 0.27 + i * 0.24, 0.063);
      }
      break;
    case "Champion":
      for (const s of sides)
        for (let i = 0; i < 4; i++) {
          const [x, y, z] = pos(s * (0.288 + i * 0.142), 0.411 + i * 0.08, 0.025);
          if (u === 0) ball(gold, x, y, z, 0.044, 0.105, 0.034).rotateZ(s * 0.45);
          else if (u === 1) box(cream, x, y, z, 0.19, 0.039, 0.046).rotateZ(s * 0.13);
          else
            plate(gold, x, y, z, 0.062, 0.147, [
              [0, 1],
              [-1, -1],
              [1, -1],
            ]).rotateZ(-s * (0.44 + 0.21 * i));
        }
      emblem(second, 0, 0.489, 0.157);
      break;
    case "Harness":
      if (u !== 1) stripe(u === 0 ? 0.617 : 0.43, 0.091, ink, u === 0 ? -1.19 : 0);
      stripe(u === 2 ? -0.43 : -0.617, 0.091, ink, u === 2 ? 0 : 1.19);
      emblem(second);
      break;
    case "Bomber":
      pockets(v);
      lace("Zipper");
      emblem(first, -0.414, 0.724, 0.094);
      break;
    case "Sailor":
      neckline(1);
      if (u === 0) emblem("Lucky knot", 0, 0.498, 0.122, "#e64242");
      else if (u === 1) for (const s of sides) panel("#e64242", 0.143, 0.567, 0.042, -0.135 * s, 0.066, s * 0.19);
      else emblem("Bow", 0, 0.668, 0.14, ink);
      for (let j = 0; j <= v; j++) panel(gold, 0.3 + j * 0.12, 0.366 + j * 0.12, 0.026, 0, 0.153, 0.596);
      break;
    case "Cardigan":
      lace(first);
      border(v);
      break;
    case "Tracksuit":
      if (u === 2) lace(first);
      else arrow(u === 0 ? 0 : 2);
      emblem(second, -0.479, 0.5, 0.105);
      break;
    case "Bone armor":
      if (u === 0)
        for (const s of sides)
          for (let i = 0; i < 3; i++) panel(cream, 0.18 + i * 0.23, 0.28 + i * 0.23, 0.027, s * 0.18, 0.31, s * 0.346);
      else if (u === 1) {
        stripe(-0.62, 0.086, cream, 1.24);
        stripe(0.62, 0.086, cream, -1.24);
      } else for (let i = 1; i < 5; i++) panel(cream, 0.17 * i, 0.17 * i + 0.128, 0.03, 0, 0.091 + 0.021 * i);
      emblem(second, 0, 0.643, 0.124);
      break;
  }
}
