import * as T from "three";
export { rig, type Reaction } from "./motion";

// One GPU context per surface, including the whole party and wardrobe.
export function renderer(compact = false) {
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-2, 2, 2, -2, 0.1, 50);
  camera.position.set(0, 1.25, 9);
  camera.lookAt(0, 0, 0);
  const gl = new T.WebGLRenderer({ alpha: true, antialias: !compact });
  scene.add(new T.HemisphereLight(0xfff6ed, 0xe7c6eb, 1.13));
  for (const [x, y, z, p] of [
    [-3.8, 5, 4.5, 2.3],
    [3, 4, -4, 3.19],
    [4, 2, 3, 0.6],
  ]) {
    const light = new T.DirectionalLight(x < 0 ? 0xfff2de : z < 0 ? 0xcde5ff : 0xffebfa, p);
    light.position.set(x, y, z);
    if (!compact && x < 0) {
      gl.shadowMap.enabled = true;
      gl.shadowMap.type = T.PCFShadowMap;
      light.castShadow = true;
      light.shadow.mapSize.set(1024, 1024);
      Object.assign(light.shadow.camera, { left: -2.8, right: 2.8, top: 2.8, bottom: -2.8, near: 3, far: 13 });
      light.shadow.camera.updateProjectionMatrix();
      light.shadow.normalBias = 0.009;
      light.shadow.radius = 2.1;
      light.shadow.bias = -0.0004;
    }
    scene.add(light);
  }
  const contacts: T.Mesh<T.PlaneGeometry, T.ShaderMaterial>[] = [];
  const feet = new WeakMap<T.Group, T.Object3D[]>();
  const point = new T.Vector3();
  if (!compact) {
    const shadow = new T.Mesh(
      new T.PlaneGeometry(2.65, 1.47),
      new T.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        vertexShader:
          "varying vec2 v; void main(){v=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
        fragmentShader: "varying vec2 v; void main(){gl_FragColor=vec4(.22,.08,.14,.4*exp(-16.*dot(v,v)));}",
      }),
    );
    shadow.rotation.x = -1.34;
    shadow.position.y = -1.46;
    scene.add(shadow);
    for (let j = 0; j < 2; j++) {
      const contact = new T.Mesh(
        new T.PlaneGeometry(1.48, 1.69),
        new T.ShaderMaterial({
          transparent: true,
          depthWrite: false,
          uniforms: { strength: { value: 0.4 } },
          vertexShader: shadow.material.vertexShader,
          fragmentShader:
            "varying vec2 v; uniform float strength;void main(){gl_FragColor=vec4(.146,.059,.115,strength*exp(-18.*dot(v,v)));}",
        }),
      );
      contact.rotation.x = -Math.PI / 2;
      scene.add(contact);
      contacts.push(contact);
    }
  }
  function draw(root: T.Group, w: number, h: number, zoom = 1, offset = -0.17) {
    if (!w || !h) return;
    // Wardrobe tiles and the squad share a surface. It only grows, as resizing is costly when a
    // tile and the party animate in the same frame. The picture is at its bottom left.
    const width = compact ? Math.max(w, gl.domElement.width) : w;
    const height = compact ? Math.max(h, gl.domElement.height) : h;
    if (gl.domElement.width !== width || gl.domElement.height !== height) gl.setSize(width, height, false);
    gl.setViewport(0, 0, w, h);
    gl.setScissorTest(compact);
    if (compact) gl.setScissor(0, 0, w, h);
    camera.left = (-2 * w) / h;
    camera.right = -camera.left;
    camera.zoom = zoom;
    camera.updateProjectionMatrix();
    scene.position.y = offset;
    if (!compact) {
      if (!feet.has(root))
        feet.set(
          root,
          root.children.filter((child) => child.name === "feet"),
        );
      const anchors = feet.get(root)!;
      contacts.forEach((shade, i) => {
        const boot = anchors[i];
        shade.visible = !!boot;
        if (!boot) return;
        boot.localToWorld(point.set(0, -0.917, 0.09));
        const clearance = Math.max(0, point.y + 1.46);
        shade.material.uniforms.strength.value = 0.54 * Math.exp(-5 * clearance);
        shade.position.set(point.x, -1.465, point.z);
        shade.scale.setScalar(1 + 0.62 * clearance);
      });
    }
    scene.add(root);
    gl.render(scene, camera);
    scene.remove(root);
  }
  function dispose() {
    scene.traverse((o) => {
      if (o instanceof T.DirectionalLight) o.dispose();
      if (o instanceof T.Mesh) {
        o.geometry.dispose();
        o.material.dispose();
      }
    });
    gl.dispose();
  }
  return { canvas: gl.domElement, draw, dispose };
}

// Position party members in one pass. Spacing follows the square viewport of
// each member so a wider canvas adds companions without resizing the player.
export function partyGroup(actors: T.Group[], zoom: number) {
  const group = new T.Group();
  actors.forEach((actor, i) => {
    actor.position.x = ((i - (actors.length - 1) / 2) * 4) / zoom;
    group.add(actor);
  });
  return group;
}

// Center thumbnail cameras on the actual attachment, including off-axis hands.
// The live full-body preview retains all of its neighbors for context.
export function framePart(world: T.Group, slot: string) {
  const target = world.getObjectByName(slot === "head" ? "headMount" : slot === "gloves" ? "gloveMount" : slot);
  if (!target) return;
  world.position.x = 0;
  world.updateMatrixWorld(true);
  const box = new T.Box3().setFromObject(target);
  const wings = slot === "back" ? world.children[0].children.filter((o) => o.name === "wing") : [];
  for (const wing of wings) box.expandByObject(wing);
  if (slot === "gloves")
    target.parent?.children.filter((o) => o.name === "gloves").forEach((o) => box.expandByObject(o));
  if (box.isEmpty()) return;
  const span = box.getSize(new T.Vector3()),
    center = box.getCenter(new T.Vector3());
  if (!span.length()) return;
  const root = world.children[0];
  if (
    slot === "hand" ||
    slot === "offhand" ||
    slot === "head" ||
    slot === "back" ||
    slot === "pin" ||
    slot === "beard" ||
    slot === "mustache" ||
    slot === "glasses" ||
    slot === "hair"
  ) {
    for (const child of world.children) child.visible = child === root;
    for (let current = target; current.parent && current !== root; current = current.parent)
      for (const sibling of current.parent.children) sibling.visible = sibling === current || wings.includes(sibling);
  }
  world.position.x = -center.x;
  return { zoom: Math.min(7, 3.38 / Math.max(span.x, span.y + span.z * 0.14)), offset: -center.y + 0.139 * center.z };
}
