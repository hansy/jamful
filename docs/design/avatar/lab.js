import { Box3Helper, Group } from "three";
import { rig, renderer } from "../../../packages/avatar/src/engine";
import { fitCase, sweepPose } from "../../../packages/avatar/src/fit-cases";
import { options } from "../../../packages/avatar/src/catalog";
const $ = (id) => document.getElementById(id);
const engine = renderer(),
  canvas = engine.canvas;
$("view").append(canvas);
let actor,
  playing = !matchMedia("(prefers-reduced-motion: reduce)").matches,
  frame = 0,
  angle = 0.19,
  last = 0,
  dirty = true;
const overlay = new Group();
const boxes = [];
function show(box, color) {
  const i = overlay.children.length;
  let helper = boxes[i];
  if (!helper) {
    helper = new Box3Helper(box);
    helper.material.depthTest = false;
    helper.material.transparent = true;
    helper.renderOrder = 100;
    boxes.push(helper);
  }
  helper.box = box;
  helper.material.opacity = color === 0x594282 ? 0.18 : 0.98;
  helper.material.color.setHex(color);
  overlay.add(helper);
}
function play(v) {
  playing = v;
  $("play").textContent = v ? "Pause" : "Play";
  dirty = true;
}
function load(id, pose) {
  id = Math.max(0, Math.min(999999, Math.trunc(id) || 0));
  $("seed").value = id;
  overlay.removeFromParent();
  actor?.dispose();
  const a = fitCase(id);
  actor = rig(a, $("low").checked);
  $("outfit").textContent = [
    id ? "Case " + id : "Reference pilot",
    options.head[a.head],
    options.beard[a.beard],
    options.hand[a.hand],
    options.move[a.move],
    options.idle[a.idle],
  ].join(" · ");
  frame = pose ?? 0;
  if (pose !== undefined) {
    play(false);
    for (let j = 0; j <= frame; j++) sweepPose(actor, j);
    angle = (frame * Math.PI) / 8;
  } else {
    angle = 0.19;
    actor.update(0, angle, true);
  }
  actor.world.children[0].add(overlay);
  $("pose").value = frame;
  dirty = true;
}
function draw(t) {
  requestAnimationFrame(draw);
  if (!dirty && !playing) return;
  if (!dirty && t - last < 33) return;
  overlay.clear();
  if (playing) actor.update(Math.min(0.06, (t - last) / 1000), angle, false);
  actor.world.rotation.y = angle;
  const { contacts, volumes } = actor.inspect($("wire").checked);
  if ($("wire").checked) for (const part of volumes) show(part.box, 0x594282);
  if ($("hits").checked) for (const c of contacts) show(c.box, c.kind === "gap" ? 0xff8700 : 0xf40036);
  const labels = [...new Set(contacts.map((c) => c.a + " / " + c.b + " · " + c.kind))];
  $("frame").textContent = playing ? "Live" : frame + 1 + " / 17";
  $("state").textContent = labels.length ? "Review this pose" : "No warnings in this pose";
  $("state").className = labels.length ? "found" : "";
  $("info").textContent =
    labels.join(" · ") || volumes.length
      ? volumes.length + " collision volumes"
      : "Enable collision volumes to inspect the fit.";
  engine.draw(actor.world, 900, 760, 0.8, -0.18);
  last = t;
  dirty = false;
}
$("play").onclick = () => play(!playing);
$("pose").oninput = () => load(+$("seed").value, +$("pose").value);
$("seed").onchange = () => load(+$("seed").value);
$("low").onchange = () => load(+$("seed").value, playing ? undefined : frame);
$("prev").onclick = () => load(+$("seed").value - 1);
$("next").onclick = () => load(+$("seed").value + 1);
$("pilot").onclick = () => load(0);
for (const id of ["wire", "hits"])
  $(id).onchange = () => {
    dirty = true;
  };
canvas.onpointerdown = (e) => canvas.setPointerCapture(e.pointerId);
canvas.onpointermove = (e) => {
  if (canvas.hasPointerCapture(e.pointerId)) {
    angle += e.movementX * 0.015;
    dirty = true;
  }
};
const key = "jamful:fit-lab:1";
let saved = [];
try {
  saved = JSON.parse(localStorage.getItem(key) || "[]");
} catch {}
function list() {
  $("results").replaceChildren();
  for (const row of saved) {
    const button = document.createElement("button");
    button.textContent = "#" + row.id + " · " + row.label + " · " + (row.low ? "Squad" : "Studio");
    button.onclick = () => {
      $("low").checked = row.low;
      load(row.id, row.frame);
    };
    $("results").append(button);
  }
  try {
    localStorage.setItem(key, JSON.stringify(saved));
  } catch {}
}
$("clear").onclick = () => {
  saved = [];
  list();
};
let scanning = false;
$("scan").onclick = async () => {
  if (scanning) {
    scanning = false;
    $("scan").disabled = true;
    return;
  }
  scanning = true;
  play(false);
  $("scan").textContent = "Stop";
  const start = +$("seed").value,
    count = Math.min(+$("count").value, 1000000 - start),
    low = $("low").checked;
  let warnings = 0,
    n = 0;
  while (n < count && scanning) {
    const id = start + n;
    const test = rig(fitCase(id), low);
    let first;
    for (let j = 0; j <= 16; j++) {
      sweepPose(test, j);
      const hit = test.inspect(false).contacts[0];
      if (hit && !first) first = { id, low, frame: j, label: hit.a + " / " + hit.b + " " + hit.kind };
    }
    test.dispose();
    if (first) {
      warnings++;
      saved = [first, ...saved.filter((x) => x.id !== id || x.low !== low)].slice(0, 100);
      list();
    }
    n++;
    $("progress").value = n / count;
    $("report").textContent = n + " of " + count + " outfits · " + warnings + " flagged";
    await new Promise((resolve) => setTimeout(resolve, 0));
  }
  $("report").textContent += n === count ? " · Complete" : " · Stopped";
  $("scan").textContent = "Run sweep";
  $("scan").disabled = false;
  scanning = false;
};
list();
play(playing);
load(0);
requestAnimationFrame(draw);
