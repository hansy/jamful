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
        pos.setXYZ(
          i * m + j,
          center.x + x * u.x + y * v.x,
          center.y + x * u.y + y * v.y,
          center.z + x * u.z + y * v.z,
        );
      }
    }
    pos.needsUpdate = true;
    geo.computeVertexNormals();
  }
  return { geo, update };
}

// In catalog order. Keep broad features readable even on the small wardrobe tiles.
const coats = [
  // Velvet has a dark nap and a broad, colored grazing sheen.
  `diffuseColor.rgb *= .56 + .26*smoothstep(-.5,.7,p.y) + .16*fleck;
   diffuseColor.rgb += (.08 + tint*.68)*pow(edge,1.5);`,
  // Brushed metal
  `diffuseColor.rgb *= (.56 + .56*smoothstep(-.14,.02,band) + .13*fleck);
   glint = .64*panel + .26*pow(edge,3.) + .11*smoothstep(.0,.05,-band);`,
  // Leather
  `float pores = field(p*49.);
   diffuseColor.rgb *= .59 + .33*smoothstep(.14,.56,pores) + .29*field(p*10.);
   diffuseColor.rgb += vec3(.056,.022,.008)*edge;`,
  // Prism
  `diffuseColor.rgb=mix(tint,.55+.45*cos(6.*edge+vec3(0.,2.,4.)+p.y*3.),.63);`,
  // Tinted glass
  `glint=.42*panel+.96*edge*edge;
   diffuseColor.a = min(1.,.5+glint+.24*edge);`,
  // Wood
  `float line= p.y*48.+5.*sin(p.x*5.+p.z*3.)+3.*field(p*4.);
   float rings=.5+.5*sin(line);
   diffuseColor.rgb *= .54+.45*rings+.25*field(p*12.);
   diffuseColor.rgb += vec3(.12,.055,.014)*rings;`,
  // Stone
  `float chips=field(p*17.)+.32*field(p*51.);
   diffuseColor.rgb=mix(tint,vec3(dot(tint,vec3(.3,.59,.11))),.34);
   diffuseColor.rgb *= .46 + .55*smoothstep(.43,.55,chips)+.33*fleck;
   diffuseColor.rgb+=.17*smoothstep(.94,1.,chips);`,
  // Slime with trapped air bubbles
  `vec3 cell=p*5.5;
   vec3 bubble=fract(cell)-.5;
   float radius=length(bubble)-.19*hashCell(floor(cell))-.11;
   float ring=1.-smoothstep(.02,.065,abs(radius));
   diffuseColor.rgb *= .8+.4*(1.-smoothstep(-.6,.4,p.y));
   glint=.25*ring+.12*edge+.23*panel;`,
  // Plush: curly pile and a pair of hand-sewn panel seams.
  `float tuft=field(p*35.)+.42*field(p*79.);
   float seam=abs(p.x)-.526+.033*sin(p.y*5.);
   float stitch=length(vec2(seam*.47,mod(p.y+.36*seam,.112)-.056));
   diffuseColor.rgb=mix(tint,vec3(1.),.085+.14*edge);
   diffuseColor.rgb*=.49+.68*tuft+.33*fleck;
   diffuseColor.rgb*=.43+.57*smoothstep(.002,.024,abs(seam));
   diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.96,.82,.56),.93*(1.-smoothstep(.009,.017,stitch)));`,
  // Smooth molded rubber
  `diffuseColor.rgb *= .91;`,
];

export function finish(color: string, _low: boolean, style?: number) {
  // Uncoated parts get their own materials when the outfit is assembled.
  if (style === undefined) {
    const metal = ["#ffa928", "#c4c7da"].includes(color);
    return new T.MeshStandardMaterial({
      color,
      roughness: metal ? 0.32 : color === "#874227" ? 0.48 : 0.69,
      metalness: metal ? 0.48 : 0,
    });
  }
  const mat = new T.MeshStandardMaterial({
    color,
    roughness: [0.96, 0.26, 0.49, 0.26, 0.12, 0.71, 0.94, 0.14, 0.98, 0.44][style],
    metalness: style === 1 ? 0.58 : 0,
    transparent: style === 4,
    emissive: style === 7 ? color : 0,
    emissiveIntensity: 0.23,
  });
  mat.onBeforeCompile = (shader) => {
    shader.vertexShader =
      "varying vec3 coatPosition;\n" +
      shader.vertexShader.replace(
        "#include <begin_vertex>",
        "#include <begin_vertex>\n coatPosition=position;",
      );
    shader.fragmentShader =
      `
varying vec3 coatPosition;
float hashCell(vec3 pos) {
  vec3 q=fract(pos*vec3(.1031,.103,.0973));
  q+=dot(q,q.yxz+33.33);
  return fract((q.x+q.y)*q.z);
}
float field(vec3 pos) {
  vec3 a=floor(pos),f=smoothstep(0.,1.,fract(pos));
  vec3 x=vec3(1,0,0),y=x.yxz,z=x.yzx;
  return mix(mix(mix(hashCell(a),hashCell(a+x),f.x),mix(hashCell(a+y),hashCell(a+y+x),f.x),f.y),
             mix(mix(hashCell(a+z),hashCell(a+x+z),f.x),mix(hashCell(a+y+z),hashCell(a+y+x+z),f.x),f.y),f.z);
}
` +
      shader.fragmentShader
        .replace(
          "#include <color_fragment>",
          `#include <color_fragment>
 vec3 p=coatPosition;
 vec3 tint=diffuseColor.rgb;
 vec3 viewDir=normalize(vViewPosition);
 vec3 coatNormal=normalize(vNormal);
 float edge=clamp(1.-abs(dot(coatNormal,viewDir)),0.,1.);
 vec3 ray=reflect(-viewDir,coatNormal);
 float band=ray.y+.32*ray.x;
 float panel=smoothstep(.18,.26,band)*(1.-smoothstep(.46,.56,band));
 float fleck=(hashCell(floor(p*142.))-.5)*(1.-smoothstep(.006,.026,length(fwidth(p))));
 float glint=0.;
 ${coats[style]}
 `,
        )
        .replace(
          "#include <opaque_fragment>",
          `outgoingLight+=glint*vec3(.85,.94,1.);
 #include <opaque_fragment>`,
        );
  };
  mat.customProgramCacheKey = () => "body-coat-" + style;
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
