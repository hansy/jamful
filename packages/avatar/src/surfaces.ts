import * as T from "three";

// Rings use a moving frame so a taper can curl back over itself.
export function sweep(points: number[][], segments: number, sides: number) {
  const curve = new T.CatmullRomCurve3(points.map(([x, y, z]) => new T.Vector3(x, y, z)));
  const frames = curve.computeFrenetFrames(segments, false);
  const positions: number[] = [],
    indices: number[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments,
      p = curve.getPointAt(t);
    const f = curve.getUtoTmapping(t, 0) * (points.length - 1),
      j = Math.min(Math.floor(f), points.length - 2);
    const radius = T.MathUtils.lerp(points[j][3], points[j + 1][3], f - j);
    for (let s = 0; s < sides; s++) {
      const theta = (2 * Math.PI * s) / sides;
      const v = p
        .clone()
        .addScaledVector(frames.normals[i], Math.cos(theta) * radius)
        .addScaledVector(frames.binormals[i], Math.sin(theta) * radius);
      positions.push(v.x, v.y, v.z);
      const k = i * sides + s,
        l = i * sides + ((s + 1) % sides);
      if (i < segments) indices.push(k, l, k + sides, l, l + sides, k + sides);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}
export function brim(low: boolean, edge: boolean) {
  const g = edge
    ? new T.TorusGeometry(0.987, 0.028, 6, low ? 24 : 80)
    : new T.SphereGeometry(1, low ? 24 : 80, low ? 10 : 20);
  if (edge) g.rotateX(Math.PI / 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      z = p.getZ(i);
    p.setXYZ(i, x, p.getY(i) * (edge ? 1 : 0.064) + 0.16 * x * x - 0.068 * z + 0.068 * x * z, z * 0.84);
  }
  g.computeVertexNormals();
  return g;
}

// Solve the middle joint in the limb's bend plane. The end remains planted
// even when the torso shifts, leans or squashes.
export function limb(low: boolean, radius: number, leg: boolean) {
  const n = low ? 4 : 10,
    m = low ? 6 : 12;
  const geo = new T.BufferGeometry(),
    pos = new T.BufferAttribute(new Float32Array((n + 1) * m * 3), 3);
  geo.setAttribute("position", pos);
  const index: number[] = [];
  for (let i = 0; i < n; i++)
    for (let s = 0; s < m; s++) {
      const k = i * m + s,
        l = i * m + ((s + 1) % m);
      index.push(k, l, k + m, l, l + m, k + m);
    }
  geo.setIndex(index);
  const axis = new T.Vector3(),
    bend = new T.Vector3(),
    u = new T.Vector3(),
    v = new T.Vector3(),
    center = new T.Vector3(),
    mid = new T.Vector3(),
    tangent = new T.Vector3();
  function update(start: T.Vector3, end: T.Vector3) {
    axis.subVectors(end, start);
    const length = axis.length();
    axis.normalize();
    bend.set(0, leg ? 0 : -1, leg ? 1 : -0.25);
    bend.addScaledVector(axis, -axis.dot(bend)).normalize();
    mid
      .lerpVectors(start, end, 0.5)
      .addScaledVector(bend, Math.sqrt(Math.max(0.004, (leg ? 0.32 : 0.34) ** 2 - length ** 2 / 4)));
    u.crossVectors(axis, bend).normalize();
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      center
        .copy(start)
        .multiplyScalar((1 - t) ** 2)
        .addScaledVector(mid, 2 * t * (1 - t))
        .addScaledVector(end, t * t);
      tangent
        .subVectors(mid, start)
        .multiplyScalar(1 - t)
        .addScaledVector(end, t)
        .addScaledVector(mid, -t)
        .normalize();
      v.crossVectors(tangent, u);
      for (let j = 0; j < m; j++) {
        const theta = (2 * Math.PI * j) / m,
          r = radius * (1 + 0.15 * t);
        const x = r * Math.cos(theta),
          y = r * Math.sin(theta);
        pos.setXYZ(i * m + j, center.x + x * u.x + y * v.x, center.y + x * u.y + y * v.y, center.z + x * u.z + y * v.z);
      }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return { geo, update };
}

export function finish(color: string, low: boolean, style = 0) {
  const metal = style === 1 || ["#ffa928", "#c4c7da"].includes(color);
  const leather = style === 2 || color === "#874227";
  const mat = new T.MeshStandardMaterial({
    color,
    roughness: metal ? 0.32 : leather ? 0.48 : 0.69,
    metalness: metal ? 0.48 : 0,
  });
  if (style === 4) {
    mat.transparent = true;
    mat.opacity = 0.64;
    mat.roughness = 0.14;
  }
  if (style === 7) {
    mat.roughness = 0.14;
    mat.emissive.set(color);
    mat.emissiveIntensity = 0.18;
  }
  if (style === 9) mat.roughness = 0.4;
  if ((low && style !== 3) || ["#352339", "#ffffff", "#fff1cf"].includes(color)) return mat;
  // Object-space grain stays attached to the surface as the character turns.
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 localPoint;\n" +
      shader.vertexShader.replace("#include <begin_vertex>", "#include <begin_vertex>\n localPoint=position;");
    shader.fragmentShader =
      "varying vec3 localPoint;\n" +
      shader.fragmentShader.replace(
        "#include <color_fragment>",
        `#include <color_fragment>
 vec3 q=localPoint * ${metal ? "vec3(8.,260.,8.)" : leather ? "vec3(120.)" : "vec3(96.)"};
 float grain=fract(sin(dot(floor(q),vec3(12.9898,78.233,27.19)))*43758.5453);
 float weave=sin(q.x*2.+q.z)*sin(q.y*2.-q.z);
 ${style === 3 ? "float rim=1.-abs(dot(normalize(vNormal),normalize(vViewPosition)));diffuseColor.rgb=mix(diffuseColor.rgb,0.55+0.45*cos(6.*rim+vec3(0.,2.,4.)+localPoint.y*3.),.63);" : ""}
 ${style === 5 ? "diffuseColor.rgb *= .85+.16*sin(55.*localPoint.y+4.*sin(7.*localPoint.x+localPoint.z));" : style === 6 ? "diffuseColor.rgb *= .64+.47*fract(sin(dot(floor(localPoint*26.),vec3(7.12,13.08,23.1)))*43758.54);" : style === 8 ? "diffuseColor.rgb+=vec3(.54)*pow(1.-abs(dot(normalize(vNormal),normalize(vViewPosition))),2.)+grain*.076;" : ""}
 diffuseColor.rgb *= 1.0 + (grain-.5)*.105 + weave*.035;
 `,
      );
  };
  mat.customProgramCacheKey = () =>
    style > 3 ? String(style) : style === 3 ? "prism" : metal ? "metal" : leather ? "leather" : "woven";
  return mat;
}

// Horizontal cross-sections with variable toe offset and corner curvature.
// The same loft supports the sloped instep, rolled cuff and oval sole.
export function loft(rows: number[][], sides: number, power = 0.8) {
  const g = new T.BufferGeometry(),
    points: number[] = [],
    index: number[] = [];
  const rounded = (n: number) => Math.sign(n) * Math.pow(Math.abs(n), power);
  rows.forEach(([y, w, d, z], i) => {
    for (let j = 0; j < sides; j++) {
      const theta = (2 * Math.PI * j) / sides;
      points.push(w * rounded(Math.sin(theta)), y, z + d * rounded(Math.cos(theta)));
      const k = i * sides + j,
        l = i * sides + ((j + 1) % sides);
      if (i < rows.length - 1) index.push(k, l, k + sides, l, l + sides, k + sides);
    }
  });
  g.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  g.setIndex(index);
  g.computeVertexNormals();
  return g;
}
export function footwear(kind: "sole" | "upper" | "cuff", low: boolean) {
  const rows = {
    sole: [
      [-0.923, 0.001, 0.001, 0.096],
      [-0.923, 0.279, 0.39, 0.096],
      [-0.903, 0.308, 0.421, 0.096],
      [-0.823, 0.31, 0.424, 0.096],
      [-0.802, 0.296, 0.409, 0.096],
      [-0.8, 0.01, 0.01, 0.096],
    ],
    upper: [
      [-0.816, 0.29, 0.41, 0.096],
      [-0.775, 0.307, 0.421, 0.096],
      [-0.686, 0.3, 0.412, 0.09],
      [-0.62, 0.279, 0.38, 0.076],
      [-0.565, 0.253, 0.3, 0.015],
      [-0.51, 0.232, 0.246, -0.022],
      [-0.39, 0.232, 0.226, -0.028],
      [-0.39, 0.01, 0.01, -0.028],
    ],
    cuff: [
      [-0.474, 0.226, 0.225, -0.025],
      [-0.46, 0.266, 0.255, -0.025],
      [-0.34, 0.278, 0.268, -0.025],
      [-0.319, 0.263, 0.249, -0.025],
      [-0.32, 0.199, 0.188, -0.025],
      [-0.397, 0.194, 0.19, -0.025],
    ],
  };
  return loft(rows[kind], low ? 12 : 36, kind === "cuff" ? 0.93 : 0.78);
}

export function wrap(square: boolean, low: boolean) {
  const g = new T.TorusGeometry(1, 0.15, low ? 7 : 18, low ? 28 : 112);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      y = p.getY(i),
      angle = Math.atan2(y, x);
    // A superellipse follows the corners of the brick without piercing its sides.
    const r = square ? Math.pow(Math.pow(Math.cos(angle), 6) + Math.pow(Math.sin(angle), 6), -1 / 6) : 1;
    p.setXYZ(i, x * r, y * r, p.getZ(i) + 0.034 * Math.cos(3 * angle));
  }
  g.computeVertexNormals();
  return g;
}
