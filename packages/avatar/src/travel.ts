import { tools, ink, cream, gold, wood, leaf, type Kit } from "./kit";
import { options } from "./catalog";
import type { Group } from "three";

export function travel(k: Kit, arms: Group[]) {
  const { a, root, group, ball, box, rod, hoop } = tools(k);
  const signs = [-1, 1];
  const props = group(root, 0, -0.116, a.beard || a.mustache || a.face === 8 ? 1.27 : 0.91);
  const idle = options.idle[a.idle];
  const balls: Group[] = [];
  if (idle === "Read" || idle === "Gaming") {
    for (const s of signs) {
      box(idle === "Read" ? wood : ink, s * 0.17, 0, 0, 0.352, 0.377, 0.101).rotateY(-s * 0.385);
      if (idle === "Read") box(cream, s * 0.17, 0.036, -0.034, 0.322, 0.347, 0.086).rotateY(-s * 0.385);
      else ball(gold, s * 0.177, 0, 0.079, 0.06, 0.06, 0.035);
    }
  }
  if (idle === "Juggle")
    for (let i = 0; i < 3; i++) {
      balls.push(group(props));
      ball([gold, leaf, cream][i], 0, 0, 0, 0.094, 0.094, 0.094);
    }
  if (idle === "Sip" && a.hand !== 5) {
    group(arms[0], -0.54, 0.128, 0);
    rod(cream, 0, 0, 0, 0.144, 0.331);
    hoop(wood, -0.152, 0, 0, 0.084);
  }
  return function update(t: number, moving: boolean) {
    const wave = Math.sin(t * 3);
    props.visible = !!a.idle;
    props.position.y = -0.225 + 0.043 * wave;
    props.rotation.y = idle === "Read" ? 0.16 * wave : 0;
    props.rotation.z = idle === "Gaming" ? 0.14 * Math.sin(t * 7) : 0;
    for (let i = 0; i < balls.length; i++) {
      const q = i * 2.094 + t * 3.71;
      balls[i].position.set(Math.sin(q) * 0.744, Math.cos(q) * 0.677 + 0.478, 0.042);
    }
  };
}
