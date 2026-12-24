import * as T from "three";
import { gold, silver, wood } from "./kit";

const profiles = {
  metal: [0.29, 0.63],
  cloth: [0.92, 0],
  leather: [0.57, 0.02],
  hair: [0.48, 0.018],
  glass: [0.14, 0.18],
  clearGlass: [0.14, 0.18],
  ceramic: [0.28, 0],
  wood: [0.64, 0],
  eye: [0.26, 0],
  rubber: [0.84, 0],
} as const;
type Surface = keyof typeof profiles;
const defaults: Record<string, Surface> = {
  headMount: "cloth",
  shirt: "cloth",
  outer: "cloth",
  back: "leather",
  wear: "cloth",
  feet: "leather",
  hand: "metal",
  offhand: "metal",
  gloveMount: "leather",
  gloves: "leather",
  wrists: "leather",
  shoulders: "metal",
  waist: "leather",
  pin: "metal",
  eye: "eye",
  hair: "hair",
  beard: "hair",
  mustache: "hair",
};
const library = new Map<string, T.MeshStandardMaterial>();
const grain = `
varying vec3 pointOnItem;
float grit(vec3 p) {
  vec3 q=fract(floor(p)*vec3(.1031,.103,.0973));
  q+=dot(q,q.yxz+33.33);
  return fract((q.x+q.y)*q.z);
}
float threads(float phase){
 return sin(phase)*(1.-smoothstep(1.,3.,fwidth(phase)));
}
`;
// Pigment and highlights stay in the mesh frame. Use the local projected
// width to fade fine fibers before they alias in the small party preview.
const patterns: Partial<Record<Surface, string>> = {
  cloth: `vec2 uv=vec2(q.x+.56*q.z,q.y-.36*q.z);
 float warp=threads(uv.x*303.+.7*sin(uv.y*197.));
 float weft=threads(uv.y*307.+.7*sin(uv.x*192.));
 diffuseColor.rgb*=.961+.119*warp*weft+.052*threads(155.*(uv.x-uv.y))+.131*noise;
 diffuseColor.rgb+=vec3(.092,.066,.051)*edgeLight*edgeLight;`,
  leather: `float pores=mix(grit(q*76.),.5,smoothstep(.006,.026,length(fwidth(q))));
 diffuseColor.rgb*=.88+.21*pores+.137*noise;
 diffuseColor.rgb+=.021*edgeLight;`,
  metal: `diffuseColor.rgb*=.979+.08*threads(q.y*561.+.79*sin(q.x*34.))+.053*noise;`,
  wood: `float ring=length(vec2(q.x+.04*sin(q.y*8.),q.z+.1*sin(3.*q.y+q.x)));
 float grain=threads(ring*139.+1.42*sin(q.y*13.+q.z*3.));
 diffuseColor.rgb*=.896+.156*grain+.093*noise+.082*threads(q.y*46.+3.*sin(7.*q.x+q.z));`,
  hair: `float strands=threads((q.x+.52*q.z)*264.+3.1*sin(q.y*9.+2.85*q.z));
 diffuseColor.rgb*=.982+.082*strands+.056*noise;
 diffuseColor.rgb+=vec3(.052,.033,.023)*edgeLight*edgeLight;`,
  ceramic: `diffuseColor.rgb*=.984+.065*noise;`,
  glass: `diffuseColor.rgb+=vec3(.063,.134,.173)*edgeLight*edgeLight;`,
};
function material(surface: Surface, color: string, low: boolean) {
  const key = surface + color + low;
  const cached = library.get(key);
  if (cached) return cached;
  const [roughness, metalness] = profiles[surface];
  const mat = new T.MeshStandardMaterial({ color, roughness, metalness });
  mat.name = surface;
  if (surface === "clearGlass") {
    mat.transparent = true;
    mat.opacity = 0.32;
    mat.depthWrite = false;
  }
  const reflect = surface === "metal" || surface === "glass" || surface === "clearGlass";
  if (reflect || (!low && patterns[surface])) {
    mat.onBeforeCompile = (shader) => {
      shader.vertexShader =
        "varying vec3 pointOnItem;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
 pointOnItem=position*vec3(length(modelMatrix[0].xyz),length(modelMatrix[1].xyz),length(modelMatrix[2].xyz));`,
        );
      shader.fragmentShader =
        grain +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          `#include <color_fragment>
 vec3 q=pointOnItem;
 float edgeLight=1.-abs(dot(normalize(vNormal),normalize(vViewPosition)));
 float noise=(grit(q*181.)-.5)*(1.-smoothstep(.003,.023,length(fwidth(q))));
 ${low ? "" : (patterns[surface] ?? "")}`,
        );
      if (reflect)
        shader.fragmentShader = shader.fragmentShader.replace(
          "#include <opaque_fragment>",
          `
 vec3 reflected=reflect(-normalize(vViewPosition),normal);
 float strip=reflected.y+.36*reflected.x;
 float window=smoothstep(.25,.35,strip)*(1.-smoothstep(.52,.67,strip));
 float bounce=pow(1.-abs(dot(normal,normalize(vViewPosition))),3.);
 outgoingLight+=(.053+.24*window+.176*bounce)*mix(diffuseColor.rgb,vec3(.84,.93,1.),${surface === "metal" ? ".33" : ".71"});
 #include <opaque_fragment>`,
        );
    };
    mat.customProgramCacheKey = () => surface + low;
  }
  library.set(key, mat);
  return mat;
}

export function dress(root: T.Group, body: T.Mesh, low: boolean) {
  function visit(node: T.Object3D, inherited: Surface) {
    const local: Surface = node.userData.surface ?? defaults[node.name] ?? inherited;
    if (node instanceof T.Mesh && node !== body) {
      const color = "#" + node.material.color.getHexString();
      const surface: Surface =
        node.userData.surface ??
        (local === "eye"
          ? "eye"
          : color === gold || color === silver
            ? "metal"
            : color === wood && local !== "hair"
              ? "wood"
              : local);
      node.material = material(surface in profiles ? surface : "cloth", color, low);
      node.castShadow = !low && surface !== "eye" && surface !== "clearGlass";
      node.receiveShadow = !low;
    }
    for (const child of node.children) visit(child, local);
  }
  visit(root, "rubber");
}
