import { eyeGap } from "./fit";
import { flex } from "./physics";
import { variant } from "./variants";
import { beard, hair, mustache, sculpt, shade, faceDepth } from "./face-sculpt";
import { tools, ink, cream, gold, silver, type Kit } from "./kit";
import { eyeScale, options, size } from "./catalog";
import type { Group } from "three";

export function eye(k: Kit, s: number, pupil: Group) {
  const { a, ball, box, hoop, star, gem, attach } = tools(k);
  const style = a.eyes;
  // Opaque lenses occlude the entire socket, even at the widest eye setting.
  const frame = options.glasses[a.glasses];
  const patch = variant(a, "glasses", 0);
  if (
    ["Shades", "Goggles", "Visor", "Cyclops", "Star shades"].includes(frame) ||
    (frame === "Eyepatch" && (patch === 2 || s === (patch === 1 ? 1 : -1)))
  )
    return;
  if (style === 5 || (style === 12 && s > 0)) {
    const { tube } = tools(k);
    tube(
      [
        [-0.14, 0, 0.065, 0.029],
        [0, 0.085, 0.075, 0.036],
        [0.14, 0, 0.065, 0.029],
      ],
      ink,
    );
    return;
  }
  const h = [
    0.269, 0.21, 0.167, 0.279, 0.24, 0.21, 0.25, 0.185, 0.226, 0.239, 0.177, 0.21, 0.23, 0.12, 0.135, 0.237,
  ][style];
  if (style === 7 || style === 14) box(style === 14 ? ink : cream, 0, 0, 0.01, 0.408, h * 2, 0.134);
  else ball(cream, 0, 0, 0.003, 0.212, h, 0.097).rotateZ(style === 1 ? s * 0.46 : 0);
  if (style === 1 || style === 13)
    box(ink, 0, style === 1 ? 0.144 : 0.081, 0.091, 0.358, 0.045, 0.035).rotateZ(
      style === 1 ? s * 0.38 : -s * 0.14,
    );
  attach(pupil);
  if (style === 6) star(ink, 0, 0, 0.104, 0.135);
  else if (style === 7) box(ink, 0, 0, 0.09, 0.171, 0.241, 0.063);
  else if (style === 8) ball(ink, 0, 0, 0.091, 0.041, 0.174, 0.041);
  else if (style === 9) {
    hoop(ink, 0, 0, 0.105, 0.107);
    ball(ink, 0, 0, 0.109, 0.052, 0.054, 0.03);
  } else if (style === 10) {
    ball(ink, 0, 0, 0.085, 0.114, 0.114, 0.036);
    for (const i of [-1, 1]) ball(cream, 0.039 * i, 0, 0.119, 0.016, 0.016, 0.009);
  } else if (style === 11)
    for (const i of [-1, 1]) ball("#ed4162", 0.041 * i, 0, 0.101, 0.082, 0.124, 0.026).rotateZ(-i * 0.638);
  else if (style === 14) box("#77fffa", 0, 0, 0.102, 0.196, 0.057, 0.033);
  else if (style === 15) gem(ink, 0, 0, 0.099, 0.106, 0.176, 0.034);
  else {
    ball(ink, 0, 0, 0.066, style === 3 ? 0.129 : 0.108, h * 0.706, 0.065);
    ball("#ffffff", 0.028, h * 0.31, 0.12, 0.04, 0.043, 0.016);
    ball("#ffedd9", -0.037, -h * 0.26, 0.123, 0.018, 0.019, 0.01);
  }
}

const signs = [-1, 1];
export function facialFeatures(k: Kit) {
  const { a } = k;
  if (a.hair) hair(k);
  if (a.beard) beard(k);
  if (a.mustache) mustache(k);
  if (a.brows) brows(k);
  if (a.glasses) eyewear(k);
  if (a.face) markings(k);
}

function brows(k: Kit) {
  const { a, root, item } = tools(k),
    { lock } = sculpt(k);
  const { c, g } = item("brows", root);
  const gap = eyeGap(a);
  const u = variant(a, "brows", 0),
    v = variant(a, "brows", 1);
  const proportion = Math.min(1, eyeScale(a) / 0.814);
  const ridge = a.brows === 2 ? 0.089 : 0;
  const weight = a.brows === 1 ? 0.065 : 0.046;
  g.scale.setScalar(1);
  g.userData.surface = "hair";
  for (const s of signs) {
    const slope =
      (a.brows === 3 ? -0.095 : a.brows === 4 ? 0.007 : 0.04) + (u === 1 ? s * 0.068 : u === 2 ? 0.098 : 0);
    const y =
      0.468 +
      Math.min(0.105, Math.max(-0.101, (eyeScale(a) - 1) * 0.22)) +
      (a.brows === 4 && s > 0 ? 0.092 : 0) +
      (u === 1 ? s * 0.044 : 0);
    const x = s * gap;
    const z = a.glasses ? eyewearDepth(k) + 0.014 : Math.max(0.409, faceDepth(k, x, y) + 0.036);
    if (a.glasses) {
      // Short curved hinge below the eyebrow bridges the upper frame.
      lock(
        c,
        [
          [0, -0.021, -0.024, 0.001],
          [0.018, -0.044, -0.039, 0.029],
          [0.035, -0.107, -0.061, 0.001],
        ],
        x,
        y,
        z,
      );
    }
    const path: [number, number, number, number][] = [
      [-0.167, -slope * 0.47, -0.01, 0.001],
      [-0.107, -slope * 0.24, 0, weight],
      [0, ridge, 0.016, weight * 0.927],
      [0.143, slope * 0.49, -0.014, v === 2 ? weight : 0.018],
      [0.184, slope * 0.55, -0.032, 0.001],
    ];
    const brow = lock(c, path, x, y, z);
    if (!a.glasses) {
      const root = lock(
        c,
        [
          [0, 0, -0.128, 0.001],
          [0, 0.001, -0.072, weight * 0.57],
          [0, 0.006, 0, 0.014],
        ],
        x,
        y + ridge * 0.76,
        z,
      );
      root.scale.z = Math.max(0.78, (z - faceDepth(k, x, y + ridge * 0.76) + 0.016) / 0.1);
    }
    brow.scale.x = s * Math.min(gap / 0.21, Math.max(0.55, proportion));
    brow.scale.y = (0.77 + 0.23 * size(a, "brows")) * Math.max(0.58, proportion);
    if (v === 1)
      lock(
        c,
        [
          [0, 0, 0, 0.001],
          [0.062, 0.02, 0.012, weight * 0.617],
          [0.177, slope * 0.55 + 0.069, -0.023, 0.001],
        ],
        x,
        y + ridge * 0.55,
        z,
      ).scale.x = s;
    if (a.brows === 5)
      lock(
        cream,
        [
          [0.024, -0.054, 0.039, 0.001],
          [0.055, 0.003, 0.05, 0.019],
          [0.071, 0.059, 0.032, 0.001],
        ],
        x,
        y + slope * 0.26,
        z,
      ).scale.x = s;
  }
}

function eyewearDepth(k: Kit) {
  return Math.max(0.719, faceDepth(k, 0, 0.21) + 0.187 + (eyeScale(k.a) - 1) * 0.14);
}
function eyewear(k: Kit) {
  const { a, root, item, group, attach, box, ball, hoop, tube, gem, star } = tools(k);
  const first = variant(a, "glasses", 0),
    trim = variant(a, "glasses", 1);
  const scale = eyeScale(a);
  const frameScale = Math.max(0.61, Math.min(1.55, scale / 1.186, eyeGap(a) / 0.262));
  const fit = ["Cyclops", "Visor"].includes(options.glasses[a.glasses])
    ? 1
    : a.eyeSize < 0
      ? Math.max(0.58, scale / 0.814)
      : a.eyeSize > 100
        ? frameScale
        : 1;
  const z = eyewearDepth(k);
  const { g, c, name } = item("glasses", root, 0, 0.213, z);
  g.scale.setScalar(0.851 + 0.149 * size(a, "glasses"));
  g.userData.surface = "metal";
  if (name === "Goggles") {
    // Allow the padded rims to yield around the ends of the temples.
    flex(g, { pivot: [0, 0, -z], axis: "z", length: z, strength: 0.028, rate: 21, mode: "swing" });
  }
  g.scale.x *= fit;
  g.scale.y *= fit;
  const gap = Math.max(0.276, eyeGap(a) / fit);
  const visor = name === "Visor" || name === "Cyclops";
  const patch = name === "Eyepatch",
    mono = name === "Monocle";
  const crystal = shade(c, 1.44);
  if (visor) {
    box(c, 0, 0, 0, 1.14, 0.377, 0.137);
    box(ink, 0, 0, 0.08, 1.004, 0.276, 0.067).userData.surface = "glass";
    const w = name === "Cyclops" ? 0.206 : 0.807;
    const glow = "#8efff5";
    if (first === 0) box(glow, 0, 0, 0.126, w, 0.071, 0.033);
    if (first === 1)
      for (let i = -2; i <= 2; i++) box(glow, i * w * 0.223, 0, 0.126, w * 0.135, 0.115, 0.03).rotateZ(-0.26);
    if (first === 2) {
      hoop(glow, 0, 0, 0.127, 0.096);
      for (const s of signs) box(glow, s * (w * 0.216 + 0.123), 0, 0.127, w * 0.39, 0.025, 0.031);
    }
  }
  if (!patch && !mono && !visor) {
    const width = gap - 0.196;
    if (first === 2)
      tube(
        [
          [-0.104, 0, 0, 0.024],
          [-0.051, 0.017, 0, 0.021],
          [0, 0.078, 0, 0.023],
          [0.051, 0.017, 0, 0.021],
          [0.104, 0, 0, 0.024],
        ],
        c,
      ).scale.x = width / 0.08;
    else {
      box(c, 0, 0.009, 0, width * 2 + 0.034, 0.049, 0.048);
      if (first === 1) box(c, 0, 0.118, 0, width * 2 + 0.146, 0.037, 0.047);
    }
  }
  for (const s of signs) {
    if ((patch || mono) && first !== 2 && s !== (first === 1 ? 1 : -1)) continue;
    const x = gap * s;
    const radius = 0.238;
    if (patch) {
      const b = ball(c, x, 0, 0.016, 0.252, 0.23, 0.084);
      b.userData.surface = "leather";
      if (trim === 1) for (const j of signs) box(cream, x, 0, 0.102, 0.206, 0.038, 0.026).rotateZ(j * 0.818);
      if (trim === 2) star(cream, x, 0, 0.108, 0.133);
      if (first !== 2) box(c, 0, 0.194, -0.087, 1.217, 0.061, 0.062).rotateZ(-s * 0.494);
      else box(c, 0, 0.03, -0.048, 0.165, 0.079, 0.054);
    } else if (!visor) {
      if (name === "Square" || name === "Reading") {
        const h = name === "Reading" ? 0.132 : 0.211;
        for (const j of signs) {
          box(c, x, h * j, 0, 0.474, 0.047, 0.043);
          box(c, x + 0.218 * j, 0, 0, 0.045, 2 * h, 0.047);
        }
      } else if (name === "Star shades" || name === "Heart frames") {
        const pts: number[][] = [];
        const heart = name === "Heart frames";
        for (let j = 0; j <= (heart ? 32 : 10); j++) {
          const angle = (2 * Math.PI * j) / (heart ? 32 : 10);
          if (heart) {
            const px = 0.242 * Math.sin(angle) ** 3,
              py =
                0.016 *
                (13 * Math.cos(angle) -
                  5 * Math.cos(2 * angle) -
                  2 * Math.cos(3 * angle) -
                  Math.cos(4 * angle));
            pts.push([px, py + 0.052, 0, 0.029]);
          } else {
            const r = j % 2 ? 0.167 : 0.277;
            pts.push([r * Math.sin(angle), r * Math.cos(angle), 0, 0.027]);
          }
        }
        tube(pts, c, x, 0, 0);
        if (!heart) star(ink, x, 0, -0.039, 0.251);
      } else {
        const h = name === "Half moon" ? 0.117 : 0.224;
        hoop(c, x, 0, 0, radius, h, 0.247);
        if (name === "Shades" || name === "Goggles") {
          const goggle = name === "Goggles";
          if (goggle) hoop(ink, x, 0, -0.062, 0.258, 0.246, 0.33);
          ball(goggle ? "#3888aa" : ink, x, 0, -0.019, 0.228, 0.218, 0.07).userData.surface = "glass";
          for (let i = 0; i < 2; i++)
            box(
              goggle ? "#a0edff" : "#ad9fb5",
              x - 0.074 + i * 0.063,
              0.063,
              0.048,
              0.025,
              0.128 - i * 0.046,
              0.013,
            ).rotateZ(-0.49);
        }
      }
      if (mono) {
        if (trim === 0) {
          const chain = group(g, x + s * 0.23, 0.006, 0.019);
          for (let j = 0; j < 8; j++) hoop(gold, s * 0.016 * Math.sin(j), -j * 0.054, 0, 0.022, 0.034);
          flex(chain, {
            pivot: [0, 0, 0],
            axis: "y",
            length: -0.38,
            rotation: "z",
            mode: "swing",
            strength: a.mustache || a.beard || a.face === 8 ? 0.135 : 0.39,
            rate: 9 + s,
          });
          attach(g);
        } else
          for (let j = 0; j < 10; j++) {
            const q = j * Math.PI * 0.2;
            const xx = x + 0.239 * Math.sin(q),
              yy = 0.226 * Math.cos(q);
            if (trim === 1) ball(gold, xx, yy, 0.031, 0.025, 0.024, 0.019);
            else box(c, xx, yy, 0, 0.067, 0.099, 0.051).rotateZ(-q);
          }
      }
    }
    const hinge = visor ? 0.541 : gap + 0.214;
    if (!mono && !patch) {
      if (trim === 1) {
        if (visor) for (const j of signs) ball(silver, s * hinge, 0.113 * j, 0.071, 0.032, 0.032, 0.022);
        else gem(crystal, s * (hinge + 0.054), 0.073, 0.044, 0.068, 0.182, 0.046).rotateZ(-s * 0.694);
      }
      if (trim === 2) {
        if (visor)
          for (const j of signs)
            gem(crystal, s * (hinge + 0.037), 0.076 * j, 0.04, 0.131, 0.054, 0.067).rotateZ(s * j * 0.457);
        else star(gold, s * hinge, 0.049, 0.048, 0.097);
      }
    }
    // Bend the temples back into the sides of the body, accounting for
    // the wider facets of the brick and gem body profiles.
    const reach = (k.side * 0.91) / g.scale.x - hinge;
    const temple = box(
      c,
      s * (hinge + reach / 2),
      0.013,
      -z * 0.5,
      0.057,
      0.061,
      Math.hypot(z, reach) + 0.051,
    );
    temple.rotation.y = -s * Math.atan2(reach, z);
  }
}

function markings(k: Kit) {
  const { a, item, root, box, ball, gem, hoop, star, tube } = tools(k);
  const { c, name, g } = item("face", root);
  const first = variant(a, "face", 0),
    detail = variant(a, "face", 1);
  g.scale.setScalar(1);
  if (name === "Respirator") {
    g.userData.surface = "metal";
    g.position.set(0, -0.201, a.wear || a.shirt ? 0.788 : 0.701);
    g.scale.setScalar(0.85 + 0.15 * size(a, "face"));
    box(c, 0, 0, 0, 0.721, 0.303, 0.278);
    for (const s of signs) {
      box(ink, s * 0.351, 0.038, -0.197, 0.073, 0.102, 0.528).rotateY(-s * 0.341);
      if (detail === 1) for (const j of signs) ball(silver, s * 0.312, j * 0.092, 0.138, 0.023, 0.023, 0.017);
      if (detail === 2) gem(cream, s * 0.221, -0.137, 0.116, 0.064, 0.143, 0.056);
    }
    if (first === 2)
      for (let i = -2; i <= 2; i++) box(ink, i * 0.102, 0, 0.15, 0.061, 0.194, 0.045).rotateZ(-0.22);
    else
      for (const s of first === 1 ? [0] : signs) {
        const x = s * 0.214;
        ball(ink, x, 0, 0.154, 0.111, 0.109, 0.066);
        hoop(silver, x, 0, 0.177, 0.11);
        for (let j = -1; j <= 1; j++) box(cream, x, j * 0.047, 0.222, 0.119, 0.017, 0.019);
      }
    return;
  }
  const patch = ["Bandage", "Scar", "Plaster"].includes(name);
  const side = patch ? [-1, 1, 0][first] : [0, -1, 1][first];
  const position = (x: number, y: number) => faceDepth(k, x, y);
  for (const s of signs) {
    if (side && s !== side) continue;
    const crowded = a.beard || a.mustache;
    const x = s * Math.min(k.side * 0.745, crowded ? 0.519 : 0.414),
      y = crowded ? 0.025 : -0.042;
    const z = position(x, y);
    const group = tools(k).group(g, x, y, z + 0.015, 0.813 + 0.187 * size(a, "face"));
    group.rotation.y =
      s *
      (a.body === 1 || a.body === 3 ? 0 : Math.min(1.01, Math.atan2(0.67 * Math.abs(x), Math.max(0.09, z))));
    if (name === "Stars") {
      const count = detail === 2 ? 3 : 1;
      for (let i = 0; i < count; i++)
        star(c, 0.084 * i, 0.06 * (i % 2), 0, i ? 0.043 : 0.098, detail === 1 ? 4 : 5);
    } else if (name === "Blush") {
      if (detail === 0) ball(c, 0, 0, 0, 0.126, 0.063, 0.024);
      if (detail === 1)
        for (let j = -1; j <= 1; j++) box(c, 0.069 * j, 0, 0.001, 0.032, 0.116, 0.031).rotateZ(-0.385);
      if (detail === 2)
        for (const j of signs) ball(c, j * 0.033, 0, 0, 0.054, 0.09, 0.021).rotateZ(-j * 0.59);
    } else if (name === "Freckles") {
      const p = [
        [-0.087, 0.019],
        [0.002, -0.032],
        [0.082, 0.024],
        [0.015, 0.063],
        [-0.084, -0.052],
        [0.096, -0.056],
      ];
      for (const [x, y] of p.slice(0, detail === 0 ? 3 : 6)) ball(c, x, y, 0, 0.023, 0.022, 0.015);
      if (detail === 2)
        for (let j = 0; j < 5; j++) {
          const [x, y] = p[j],
            [u, v] = p[j + 1];
          box(c, (x + u) / 2, (y + v) / 2, 0.004, Math.hypot(u - x, v - y), 0.011, 0.015).rotateZ(
            Math.atan2(v - y, u - x),
          );
        }
    } else if (patch) {
      box(c, 0, 0, 0, 0.236, name === "Scar" ? 0.033 : 0.091, 0.025).rotateZ(s * 0.794);
      if (name === "Plaster") box(cream, 0, 0, 0.019, 0.088, 0.084, 0.018);
      if (detail === 1)
        for (const j of signs) ball(gold, j * 0.058, s * j * 0.058, 0.021, 0.019, 0.019, 0.018);
      if (detail === 2)
        for (let j = -1; j <= 1; j++)
          box(ink, j * 0.041, s * j * 0.041, 0.028, 0.096, 0.016, 0.018).rotateZ(-s * 0.806);
    } else {
      const n = detail + 1;
      for (let i = 0; i < n; i++) {
        const t = i - (n - 1) / 2;
        if (name === "Bolt")
          tube(
            [
              [-0.025, 0.096, 0, 0.002],
              [-0.047, 0.016, 0, 0.022],
              [0.026, -0.008, 0, 0.019],
              [-0.023, -0.101, 0, 0.001],
            ],
            c,
            t * 0.088,
            0,
            0.012,
          );
        else if (name === "Whiskers") {
          const whisker = box(c, s * 0.093, t * 0.072, 0.025, 0.346, 0.021, 0.019).rotateZ(t * s * 0.21);
          flex(whisker, {
            pivot: [-s * 0.25, 0, 0],
            axis: "x",
            length: s * 0.75,
            strength: crowded ? 0.055 : 0.095,
            rate: 20 + t * 2 + s,
            wind: 0.32,
            twitch: s * (0.75 + 0.03 * t),
            mode: "swing",
            rotation: "z",
          });
        } else box(c, t * 0.089, 0, 0.016, 0.058, 0.174, 0.021).rotateZ(s * 0.537);
      }
    }
  }
}
