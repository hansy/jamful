import { constraints } from "./collision";
import * as T from "three";
import { secondary, springAxis } from "./physics";
import { proportion, type Avatar } from "./catalog";
import { make } from "./model";

function breathSignal(t: number, moving: boolean) {
  return moving ? Math.sin(t * 2.9) : 0;
}
function spring(value = 0, velocity = 0) {
  const step = (goal: number, dt: number, rate = 14) => {
    velocity += ((goal - value) * rate * rate - 1.55 * rate * velocity) * dt;
    value += velocity * dt;
    return value;
  };
  step.copy = () => spring(value, velocity);
  return step;
}
export type Reaction = "head" | "hand" | "feet" | "save" | "change" | "greet" | "spin";
export function rig(a: Avatar, low = false) {
  const model = make(a, low);
  const { root, world, arms, legs, eyes, limbs, hat, width, height, side } = model;
  let gazeX = spring(),
    gazeY = spring(),
    lean = spring(),
    springHat = spring(),
    follow = spring(),
    attention = spring();
  const rotor = a.head === 14 ? hat.getObjectByName("rotor") : undefined;
  const blade = rotor?.rotation.y ?? 0;
  const brow = root.getObjectByName("brows");
  const shoeHeight = 1 + 0.58 * (proportion(a, "footSize") - 1);
  const fit = constraints(root, world, arms, legs, a);
  let physics: ReturnType<typeof secondary> | undefined;
  const coils = world.getObjectsByProperty("name", "coil");
  const wings = world.getObjectsByProperty("name", "wing").map((node) => ({ node, rest: node.rotation.y }));
  const rear = root.getObjectByName("backRotor");
  const rearRest = rear?.rotation.z ?? 0;
  const bladeSpeed = springAxis(5, 0.95);
  const compression = springAxis(a.finish === 7 ? 11 : 18, a.finish === 9 ? 0.32 : 0.55);
  const softness = [0.7, 0.08, 0.47, 0.15, 0.12, 0.22, 0.06, 1.65, 1.19, 1.4][a.finish];
  const wrists = arms.map((_, i) =>
    springAxis([7, 10, 12, 16, 20].includes(i ? a.offhand : a.hand) ? 8 : 14),
  );
  let rotation = 0,
    previousRise: number | undefined;
  // Let the eyes lead a glance, then the torso, then the loose accessories.
  const pulse = (t: number, center: number, width: number) => Math.exp(-(((t - center) / width) ** 2));
  const nerve = a.confidence / 100,
    curiosity = a.curiosity / 100;
  let repeat = false;

  const start = new T.Vector3(),
    end = new T.Vector3();
  let seed = a.seed || 1;
  function random() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 4294967296;
  }
  let time = 0,
    clock = 0,
    nextBlink = 1 + ((random() + a.seed * 0.618034) % 1) * 2,
    nextLook = 1.4 + random(),
    lookX = 0.5,
    lookY = 0.17;
  let event: Reaction = "change",
    since = 10,
    previousAngle: number | undefined;
  const energy = 0.64 + a.energy * 0.007,
    play = a.attitude * 0.01,
    bounce = a.bounce * 0.01;
  const phase = random() * Math.PI * 2;
  // Transfer only motion state. Meshes and collision constraints belong to the new outfit.
  function pose() {
    return {
      identity: a.seed,
      time,
      clock,
      nextBlink,
      nextLook,
      lookX,
      lookY,
      repeat,
      seed,
      event,
      since,
      rotation,
      previousRise,
      gazeX: gazeX.copy(),
      gazeY: gazeY.copy(),
      lean: lean.copy(),
      springHat: springHat.copy(),
      follow: follow.copy(),
      attention: attention.copy(),
    };
  }
  function resume(state: ReturnType<typeof pose> | number) {
    if (typeof state === "number") {
      time = state;
      clock = state * energy;
      nextBlink += state;
      nextLook += state;
      return;
    }
    if (state.identity !== a.seed) return;
    ({
      time,
      clock,
      nextBlink,
      nextLook,
      lookX,
      lookY,
      repeat,
      seed,
      event,
      since,
      rotation,
      previousRise,
      gazeX,
      gazeY,
      lean,
      springHat,
      follow,
      attention,
    } = state);
  }
  function update(seconds: number, angle: number, still: boolean, pointer?: { x: number; y: number }) {
    const dt = Math.min(0.035, seconds);
    const moving = !still && a.move !== 5;
    if (moving) physics ??= secondary(world, low);
    const speed = moving ? Math.min(0.1, seconds) : 0;
    time += speed;
    clock += speed * energy;
    since += dt;
    if (time > nextBlink + 0.175) {
      const twice = !repeat && random() < 0.16 + play * 0.21;
      nextBlink = time + (twice ? 0.084 : 1.56 + random() * 3.32);
      repeat = twice;
    }
    if (time > nextLook) {
      lookX = random() * 1.8 - 0.9;
      lookY = random() - 0.5;
      nextLook = time + 0.68 + random() * (3.38 - 1.69 * curiosity);
    }
    const blink = (s: number) => (moving ? 1 - pulse(time, nextBlink + 0.068 + s * 0.009, 0.044) : 1);
    // Seeded short actions with a pause between them. Keep deliberate idle
    // choices in control, including reading, sleeping and meditation.
    const moment = clock + phase * 0.48;
    const cycle = moment % 4.53,
      act = (Math.floor(moment / 4.53) + a.seed) % 4;
    const natural = moving && !a.idle;
    const notice = natural ? pulse(cycle, 1.6, 0.59) : 0;
    const perk = natural ? pulse(cycle, 1.19, 0.21) - 0.47 * pulse(cycle, 0.91, 0.16) : 0;
    const ponder = notice * (0.38 + curiosity * 0.62);
    const tired = (1 - a.energy * 0.01) ** 3;
    const droop = natural ? tired * pulse(cycle, 2.87, 0.78) : 0;
    const check = act === 0 && a.hand ? notice : 0;
    const inspectLeft = act === 1 && a.offhand ? notice : 0;
    const proud = act === 2 ? notice * nerve : 0;
    const shy = notice * (1 - nerve);
    const dir = act % 2 ? 1 : -1;
    const shift = natural ? Math.sin(moment * 1.63) * (0.054 + 0.05 * nerve) : 0;
    const flicker = natural ? pulse(cycle, 2.49, 0.18) * play : 0;
    const flick = natural && act === 3 ? pulse(cycle, 1.91, 0.11) * play : 0;
    const focus = attention(pointer && moving ? 1 : 0, dt, 10);

    const curious = pointer && moving ? a.curiosity * 0.01 : 0;
    const dizzy = event === "spin" && moving ? Math.max(0, 1 - since / 1.65) : 0;
    const greet = event === "greet" && moving ? Math.sin(Math.min(1, since / 1.4) * Math.PI) : 0;
    const active = moving ? a.idle : 0;
    const beatPhase = Math.sin(clock * 3.6);
    const headphones = a.head === 6 || active === 10;
    const beat = headphones && moving ? Math.sin(clock * 8) : 0;
    const alert = moving ? focus * curiosity + greet : 0;

    const action = !moving || since >= 0.85 ? 0 : Math.sin((Math.PI * since) / 0.85);
    const celebrate = event === "save" ? action : event === "change" ? action * 0.36 : 0;
    const watch = event === "hand" || event === "feet" ? action : 0;
    const dx = gazeX(
      (active === 1 ? Math.sin(clock * 2) * 1.4 : 0) +
        lookX * (1 - curious) * (1 - ponder) +
        dir * ponder * 1.28 +
        (pointer?.x ?? 0) * curious * 1.7 -
        watch +
        Math.sin(since * 17) * dizzy,
      dt,
      21,
    );
    const dy = gazeY(
      ([3, 6, 7, 11].includes(active) ? -1 : active === 12 ? 1 : 0) +
        lookY * (1 - curious) +
        perk * 0.63 +
        proud -
        0.89 * check -
        1.45 * inspectLeft -
        shy +
        (pointer?.y ?? 0) * curious * 1.64 +
        celebrate +
        (event === "hand" && a.hand !== 5 ? 0.75 : -1.36) * watch +
        Math.cos(since * 17) * dizzy,
      dt,
      21,
    );
    const followX = follow(dx, dt, 10);
    const cock = dir * ponder * (0.088 + 0.135 * play);
    const squint = 1 - 0.78 * droop - 0.17 * proud - 0.15 * shy;
    if (brow) {
      brow.position.y = moving ? 0.042 * perk + 0.035 * greet - 0.036 * droop : 0;
      brow.rotation.z = moving ? 0.094 * cock + 0.093 * dir * ponder : 0;
    }
    for (const { socket, pupil, smile } of eyes) {
      const s = Math.sign(socket.position.x);
      const wink = s === 1 ? Math.max(flick, greet ** 9 * play) : 0;
      const joy = Math.max(
        greet * (s === 1 ? 1 : 0.62),
        event === "save" ? celebrate : 0,
        active === 10 ? 0.53 + 0.47 * beat : 0,
      );
      const closed = moving && joy > 0.78 && ![5, 7, 12, 14].includes(a.eyes);
      smile.visible = closed;
      socket.visible = !closed;
      smile.scale.setScalar(socket.scale.x * (1 + 0.12 * joy));
      pupil.scale.setScalar(moving ? 1 + 0.11 * ponder + 0.085 * greet - 0.11 * proud : 1);
      socket.rotation.z = moving ? s * (0.11 * shy - 0.081 * proud) + 0.05 * cock : 0;
      socket.scale.y =
        socket.scale.x *
        (active === 8 ? 0.096 : Math.max(0.055, blink(s) * (1 - wink)) * squint) *
        (1 +
          0.17 * perk +
          0.12 * ponder * s * dir +
          0.115 * celebrate +
          0.065 * alert +
          0.065 * breathSignal(clock, moving));
      pupil.position.x = !moving
        ? a.eyes === 4
          ? -0.061
          : 0.021
        : T.MathUtils.clamp((a.eyes === 4 ? -0.05 : 0.012) + dx * 0.078, -0.085, 0.085);
      pupil.position.y = !moving ? 0.008 : T.MathUtils.clamp(dy * 0.045, -0.035, 0.035);
    }
    const bored =
      active === 2
        ? 1
        : moving && !pointer && a.move === 0
          ? Math.pow(Math.max(0, Math.sin(time * 0.81 + phase)), 6)
          : 0;
    const springStep =
      natural && a.move === 0 && act === 3 ? Math.max(0, 1 - ((cycle - 1.61) / 0.22) ** 2) * bounce : 0;
    const step = clock * ([0, 5.5, 0, 0, 0, 0, 3.1, 6.2, 2.43, 3.7, 4.53, 2.78][a.move] ?? 0) + phase;
    const march = moving && [1, 6, 7, 8, 9, 10, 11].includes(a.move) && ![9, 13].includes(active);
    const sway = moving && a.move === 3;
    const breath = moving ? Math.sin(clock * 2.9 + phase) : 0;
    const hop = moving && a.move === 2 ? Math.max(0, Math.sin(clock * 4.5)) : 0;
    const jumpTime = T.MathUtils.clamp((since - 0.14) / 0.48, 0, 1);
    const jump = event === "save" && moving ? 4 * jumpTime * (1 - jumpTime) : 0;
    const glide = moving
      ? a.move === 7
        ? 0.21 * Math.abs(Math.sin(step))
        : a.move === 13
          ? 0.255 + 0.098 * beatPhase
          : a.move === 14
            ? 0.236
            : active === 9
              ? 0.194 + 0.071 * breath
              : 0
      : 0;
    const lift =
      springStep * 0.29 +
      glide +
      hop * (0.205 + 0.23 * bounce) +
      jump * 0.32 +
      (moving && a.move === 4 ? 0.17 + 0.12 * breath : 0);
    const impact =
      event === "save" && moving
        ? Math.max(0, 1 - Math.min(Math.abs(since - 0.1), Math.abs(since - 0.66)) / 0.105)
        : 0;
    const dip =
      (natural && act === 3 && a.move === 0
        ? 0.13 * bounce * (pulse(cycle, 1.28, 0.13) + pulse(cycle, 1.93, 0.115))
        : 0) +
      0.052 * droop +
      0.045 * shy -
      0.054 * perk +
      (moving && a.move === 2 ? Math.max(0, -Math.sin(clock * 4.5)) * 0.12 : 0) +
      impact * 0.118;
    const walk = march ? Math.sin(step) * [0, 1, 0, 0, 0, 0, 0.58, 0.96, 0.18, 0.54, 1.08, 0.32][a.move] : 0;
    const rise =
      lift -
      dip +
      breath * 0.047 +
      0.056 * perk +
      0.041 * proud +
      Math.abs(walk) * (0.052 + 0.09 * bounce) +
      beat * 0.04;
    const spin = T.MathUtils.clamp((angle - (previousAngle ?? angle)) / Math.max(0.01, dt), -6, 6);
    previousAngle = angle;
    world.rotation.y = angle;
    world.rotation.z = moving && a.move === 14 ? -clock * 3.61 : 0;
    world.scale.x =
      moving && a.move === 12 ? 0.065 + 0.935 * Math.min(1, Math.abs(Math.sin(clock * 2.7)) * 3.77) : 1;
    model.updateTravel(moving ? clock : 0, moving);

    const tilt = lean(
      (sway ? 0.2 : 0.054) * breath +
        shift * 0.55 +
        cock +
        0.09 * dir * proud +
        walk * 0.095 -
        dx * 0.1 * curious +
        spin * 0.017 +
        Math.sin(since * 10) * dizzy * 0.29 +
        beat * 0.099 +
        greet * 0.15,
      dt,
      10,
    );
    root.rotation.z =
      (a.lean - 50) * 0.004 +
      (!moving
        ? 0
        : tilt +
          (a.move === 10
            ? 0.115 * walk
            : a.move === 11
              ? 0.199 * Math.cos(step)
              : active === 1
                ? 0.147 * beatPhase
                : 0));
    root.rotation.x = !moving
      ? 0
      : (50 - a.confidence) * 0.0028 + watch * 0.23 - dy * 0.089 * curious + beat * 0.08;
    root.rotation.y = !moving ? 0 : walk * 0.16 + followX * (0.091 + 0.15 * curious) + dir * ponder * 0.097;
    if (moving)
      root.rotation.x +=
        0.19 * check + 0.14 * inspectLeft + 0.21 * droop + 0.088 * shy - 0.135 * proud - 0.085 * perk;
    root.rotation.x +=
      active === 8
        ? 0.226
        : active === 11
          ? 0.149 * beatPhase
          : active === 13
            ? -0.18
            : moving && a.move === 9
              ? 0.33
              : moving && a.move === 13
                ? 0.36
                : 0;
    // The ankle rises with the cuff. Keep a little leg showing beneath
    // a deep torso, especially with the shortest build and tall boots.
    const legDelta = (a.legLength - 50) * 0.0052 + 0.74 * (shoeHeight - 1);
    const clearance = (0.08 + 0.16 * (height - 1)) * Math.max(0, (50 - a.legLength) / 50);
    const crouch = active === 13 ? 0.478 : active === 9 ? 0.136 : moving && a.move === 9 ? 0.142 : 0;
    root.position.set(
      shift + dir * ponder * 0.096 + walk * 0.084 + (sway ? 0.1 * breath : 0),
      rise + (height - 1) * 0.5 + legDelta + clearance - crouch,
      0,
    );
    const fallSpeed = ((previousRise ?? rise) - rise) / Math.max(dt, 0.01);
    previousRise = rise;
    const squash =
      softness * (dip * 0.81 + compression(T.MathUtils.clamp(fallSpeed * 0.039, -0.061, 0.085), dt, !moving));
    root.scale.set(width * (1 + squash * 0.5), height * (1 + breath * 0.014 - squash), 1 + squash * 0.39);
    root.updateMatrix();
    const rigid = [2, 4, 6, 8, 12, 15, 16, 18, 19, 20, 26, 28, 40].includes(a.head);
    const lag = springHat(-tilt * 0.37 - rise * 0.14 + spin * 0.031, dt, 11);
    const limit = rigid ? 0.047 : a.hair ? 0.085 : 0.108;
    hat.rotation.z =
      T.MathUtils.clamp((a.hatTilt - 50) * 0.006 + (a.head === 1 ? 0.043 : 0), -limit, limit) +
      (moving ? T.MathUtils.clamp(lag, -1, 1) * (rigid ? 0.09 : 0.33) : 0);
    hat.position.y = model.hatRest + (event === "head" && moving ? action * 0.018 : 0);
    rotation += dt * bladeSpeed(4 + 6 * bounce + Math.abs(spin) * 3 + lift * 17, dt, !moving);
    if (rotor) rotor.rotation.y = blade + (moving ? rotation : 0);
    if (rear) rear.rotation.z = rearRest + (moving ? rotation : 0);
    for (const { node, rest } of wings)
      node.rotation.y =
        rest +
        Math.sign(node.position.x) *
          (moving
            ? (0.069 + lift * 0.36) *
                Math.sin(clock * (1 + a.wingSpeed * 0.085 + (a.back === 15 ? 3 : 0)) + phase) +
              lift * 0.18
            : 0);
    for (let i = 0; i < 2; i++) {
      const s = i ? 1 : -1;
      const stride = s * walk;
      const shuffleFoot = natural && !march && a.move === 0 && s === -dir ? pulse(cycle, 1.8, 0.49) : 0;
      const high =
        shuffleFoot * 0.4 +
        Math.pow(Math.max(0, stride), 0.72) +
        (i ? bored * 0.38 * Math.abs(Math.sin(time * 8)) : 0);
      const ankle = legs[i];
      ankle.position.set(
        s * (0.307 + 0.085 * width + (0.041 * a.confidence) / 100) + s * high * 0.058,
        -0.54 + lift + high * 0.285 + (event === "feet" && i ? action * 0.19 : 0),
        march ? -s * Math.cos(step) * 0.34 : s * 0.043 + 0.138 * shuffleFoot,
      );
      ankle.rotation.x = march ? s * Math.cos(step) * 0.79 * high : -lift * 0.47;
      ankle.rotation.y = s * (0.125 + (0.16 * a.confidence) / 100);
      // Rotate the boot about its sole, keeping the stance foot at ground level.
      ankle.position.y += 0.115 * high;

      ankle.rotation.z = s * lift * 0.28;
      if (active === 13 || active === 9) {
        ankle.position.z = 0.516;
        ankle.rotation.x = -0.73;
        ankle.position.y += active === 9 ? 0.17 : -0.11;
      }
      if (moving && a.move === 11) {
        ankle.position.x += s * 0.235 * Math.cos(step);
        ankle.rotation.y += 0.42 * Math.cos(step);
      }
      if (moving && a.move === 8) ankle.position.z *= 0.43;

      const shock =
        (a.feet === 15 ? 1.25 : a.feet === 10 || a.feet === 19 ? 0.85 : 0.32) * Math.max(0, dip) * (1 - high);
      // Grow the boot upwards from the sole and widen the stance just enough
      // for the inner edges to clear one another, including the turned toes.
      ankle.scale.y = shoeHeight * (1 - shock);
      ankle.position.y += 0.94 * (ankle.scale.y - 1);
      const stance = ankle.scale.x * (0.31 + 0.3 * Math.abs(Math.sin(ankle.rotation.y))) + 0.012;
      ankle.position.x = s * Math.max(stance, s * ankle.position.x);
      const arm = arms[i];
      const wave = i && moving ? Math.max(greet, act === 3 ? notice * play : 0) : 0;
      const free = i ? a.offhand === 0 : a.hand === 0;
      const guard = (i ? a.offhand : a.hand) === 6;
      const wand = !i && a.hand === 1;
      const sip = !i && a.hand === 5 ? watch : 0;
      const reach = (active === 14 ? 0.92 : wave) * (free ? 1.59 + 0.37 * Math.sin(clock * 16) : 0.14);

      const swing = event === "hand" && !i ? action : 0;
      arm.position.set(s * (side - 0.1), -0.055 + breath * 0.038, 0);
      const rest = free ? -1.03 + 0.32 * nerve + 0.14 * proud - 0.23 * shy : guard ? -0.24 : -0.16;
      const strideArm = march ? Math.cos(step) * s : 0;
      arm.rotation.z =
        s *
        (rest +
          reach +
          celebrate * (free ? 1.64 : 0.36) +
          hop * (free ? 1.05 : 0.34) +
          swing * 0.45 +
          breath * 0.11 +
          0.2 * Math.abs(strideArm) +
          beat * 0.28);
      arm.rotation.x = (guard ? 0.04 : 0) + swing * 0.19 + strideArm * 0.13;
      if (a.hand === 2 && !i) arm.rotation.x += swing * 0.24;
      if (a.hand === 5 && !i) arm.rotation.z += sip * 0.36;
      if (a.head === 6 && free) arm.rotation.z += s * beat * 0.13;
      arm.rotation.y =
        -s *
        ((free ? 0.38 : 0.12) +
          strideArm * (free ? 0.87 : 0.46) +
          sip * 0.82 +
          breath * (100 - a.coordination) * 0.003);
      // Bend the free arm upward, placing the glove forward on the upstroke.
      arm.position.y +=
        (free ? 0.11 : 0.052) * Math.abs(strideArm) + 0.12 * wave + 0.12 * swing + (wand ? 0.19 : 0);
      if (wand) {
        arm.position.x -= 0.179;
        arm.rotation.z = 0.215 + 0.034 * breath + 0.052 * swing + 0.03 * walk;
        arm.rotation.y = 0.12 + strideArm * 0.19;
      }

      if (active === 3 || active === 6) {
        arm.rotation.y = -s * 1.99;
        arm.position.z = 0.296;
        arm.rotation.z = s * 0.06;
      }
      if (active === 4 && !i) arm.rotation.z = -0.123 * (1 + beatPhase);
      if (active === 5 && !i) arm.rotation.x += 0.714 + 0.815 * beatPhase;
      if (active === 7 && i) {
        arm.rotation.z = -0.47 + 0.199 * beatPhase;
        arm.position.z = 0.191;
      }
      if (active === 9) arm.rotation.z = s * 0.27;
      if (active === 11 && !i) arm.rotation.y = 1.151;
      if (active === 12) arm.rotation.z = s * 0.448 * beatPhase;
      if (active === 15) arm.rotation.z = s * (1.101 + 0.264 * breath);
      // A held prop stays upright. Keep gestures in the elbow and
      // shoulder so a long blade cannot sweep through the face.
      const presenting = [3, 6, 12].includes(a.idle) || (a.idle === 4 && !i && a.hand !== 5);
      if (!free && !presenting) {
        const inspect = i ? inspectLeft : check;
        const toast = (i ? a.offhand : a.hand) === 5 && (active === 4 || check);
        arm.rotation.z = s * T.MathUtils.clamp(s * arm.rotation.z, -0.32, 0.19);
        arm.rotation.y = T.MathUtils.clamp(arm.rotation.y, -0.43, 0.43) - s * 0.26 * inspect;
        arm.position.y += 0.156 * inspect + 0.09 * wave;
        arm.position.z += 0.23 * inspect;
        if (toast) {
          const raise = active === 4 ? 0.5 + 0.5 * beatPhase : check;
          arm.position.z = 0.73 * raise;
          arm.position.y += 0.15 * raise;
          arm.rotation.x = -0.42 * raise;
        }
      } else if (free && !presenting && !active) {
        arm.rotation.y -= s * (shy * 0.77 + ponder * 0.23);
        arm.rotation.z += s * (perk * 0.29 + proud * 0.25 + springStep * 0.77);
        arm.position.z += 0.135 * (1 + shy) + greet * 0.078;
        arm.position.y += 0.06 * Math.sin(clock * 2.9 + phase + s * 0.64);
        if (a.head === 6) arm.position.y += 0.1 * beat * s;
        if (nerve < 0.33) arm.rotation.y -= s * 0.44 * ponder;
        if (i && inspectLeft) {
          arm.position.z += inspectLeft * 0.385;
          arm.rotation.z -= inspectLeft * 0.21;
        }
      }
      if (active === 3 || active === 6) {
        arm.position.z += a.beard || a.mustache || a.face === 8 ? 0.38 : 0;
        arm.position.y -= 0.11;
        arm.position.x = s * (0.61 + Math.sin(phase + clock * 2) * 0.02);
        arm.rotation.y = -s * 1.91;
      }
      if (active === 4 && !i) {
        const tip = 0.5 + 0.5 * beatPhase;
        arm.position.z = 0.31 + 0.46 * tip + (a.beard || a.mustache ? 0.29 : 0);
        arm.position.x = -side + 0.29 * tip;
        arm.position.y = -0.24 + 0.12 * tip;
        arm.rotation.y = tip * 1.64;
        arm.rotation.x = -0.45 * tip;
      }
      if (active === 4 && !i && a.hand === 5) {
        // Carry the mug in front of the face instead of through the jaw.
        arm.position.z = Math.max(arm.position.z, 1.08 + (a.beard || a.mustache ? 0.24 : 0));
      }
      if (natural) {
        const study = i ? inspectLeft : check;
        arm.rotation.z += s * (0.14 * study + 0.087 * flicker);
        arm.rotation.y -= s * (0.19 * study + 0.052 * Math.sin(moment * 3.5 + s));
        arm.position.y += 0.11 * study + 0.038 * Math.sin(moment * 3.17 + s * 0.73) - s * shift * 0.22;
        if (free && a.shoulders) arm.position.x += s * 0.122;
      }
      const inertia = wrists[i](
        T.MathUtils.clamp(-fallSpeed * 0.055 - s * spin * 0.018, -0.14, 0.14),
        dt,
        !moving,
      );
      if (!presenting && moving) {
        arm.rotation.x += inertia * (free ? 1 : 0.32);
        arm.position.y += inertia * (a.limbs === 1 ? 0.88 : 0.36);
      }
      // Change reach along the posed arm. Preserve authored two-hand contacts.
      if (!presenting && !(active === 4 && !i)) {
        const reachDelta = (a.armLength - 50) * 0.0047;
        end
          .set(s * 0.53, -0.15, 0.055)
          .applyQuaternion(arm.quaternion)
          .normalize();
        arm.position.addScaledVector(end, reachDelta);
      }
      model.grips[i]?.(presenting);
    }
    for (const node of coils) node.scale.y = 1 - T.MathUtils.clamp(squash * 1.6 + dip * 0.6, -0.18, 0.32);
    physics?.update(Math.min(0.1, seconds), spin, time, moving);
    fit.solve(dt, moving);
    for (let i = 0; i < 2; i++) {
      const arm = arms[i],
        s = i ? 1 : -1;
      const ankle = legs[i];
      start.set(s * 0.327, -0.49, 0).applyMatrix4(root.matrix);
      end
        .set(0, -0.53 * ankle.scale.y, 0)
        .applyQuaternion(ankle.quaternion)
        .add(ankle.position);
      limbs[i * 2].update(start, end);
      arm.updateMatrix();
      start.set(s * (side - 0.13), 0.003, 0);
      end.set(s * 0.53, -0.15, 0.055).applyMatrix4(arm.matrix);
      limbs[i * 2 + 1].update(start, end);
    }
  }
  return {
    world,
    inspect: fit.inspect,
    update,
    resume,
    pose,
    get elapsed() {
      return time;
    },
    dispose() {
      physics?.dispose();
      model.dispose();
    },
    react(kind: Reaction) {
      event = kind;
      since = 0;
    },
  };
}
