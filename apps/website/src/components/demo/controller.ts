/**
 * Runs the homepage demo on the markup from `markup.ts`. It works on the DOM
 * directly: the whole thing is choreography (hops, looks, bubbles).
 */
import { GAMES, GREETINGS, REPLIES } from "./data";
import {
  YOU,
  countLabel,
  coverHtml,
  crowdHtml,
  heartSvg,
  historyOf,
  lineHtml,
  peopleIn,
  scaleFor,
  seedOf,
  shelfIcon,
  type Message,
} from "./markup";
import { characterClass, characterSvg } from "#/lib/character-svg";

/** Starts the demo inside `root`. Returns a function that undoes everything. */
export function createDemo(root: HTMLElement): () => void {
  const initial = root.innerHTML;
  const controller = new AbortController();
  const { signal } = controller;
  const timers = new Set<number>();
  const calm = window.matchMedia("(prefers-reduced-motion: reduce)");

  const later = (run: () => void, ms: number) => {
    if (signal.aborted) return;
    const id = window.setTimeout(() => {
      timers.delete(id);
      run();
    }, ms);
    timers.add(id);
  };
  // After cleanup the timer never fires, so anything waiting just stops.
  const wait = (ms: number) => new Promise<void>((resolve) => later(resolve, ms));

  const el = <T extends HTMLElement = HTMLElement>(name: string) =>
    root.querySelector<T>(`[data-el="${name}"]`)!;
  const stage = el("stage");
  const site = el("site");
  const chat = el("chat");
  const panel = el("panel");
  const likeButton = el("like");
  const shelfButton = el("shelf");
  const nextButton = el("next");
  const input = el<HTMLInputElement>("msg");
  const me = el("me");

  let game = 0;
  let busy = false;
  let shelfOpen = false;
  /** Bumped on every hop, so talk from the last game is dropped. */
  let token = 0;
  let auto = true;
  let onScreen = false;
  const liked = new Set<number>();
  const muted = new Set<string>();
  const logs = new Map<number, Message[]>();

  const logOf = (i: number) => {
    let log = logs.get(i);
    if (!log) logs.set(i, (log = historyOf(i)));
    return log;
  };
  const present = () => peopleIn(game).filter((n) => !muted.has(n));
  const crowd = () => [...stage.querySelectorAll<HTMLElement>(".crowd")].at(-1);
  const all = () => [...((crowd()?.children ?? []) as HTMLCollectionOf<HTMLElement>)];
  const find = (name: string) => (name === YOU ? me : all().find((e) => e.dataset.n === name));
  /** Offset from the middle of the stage. You stand at 0. */
  const offset = (e: HTMLElement) => Number(e.dataset.x ?? 0);
  const body = (e: HTMLElement) => e.firstElementChild as HTMLElement;

  const face = (e: HTMLElement, x: number, y = 0) => {
    e.style.setProperty("--ex", `${x}px`);
    e.style.setProperty("--ey", `${y}px`);
  };
  const rest = (e: HTMLElement) => {
    e.style.removeProperty("--ex");
    e.style.removeProperty("--ey");
  };
  /** Everyone else looks at `target`. */
  const watch = (target: HTMLElement, ms = 1300) => {
    const others = [...all(), me].filter((e) => e !== target);
    others.forEach((e, i) =>
      later(() => {
        const x = Math.max(-3.4, Math.min(3.4, (offset(target) - offset(e)) / 22));
        face(e, x, target === me ? 0 : -0.5);
      }, i * 22),
    );
    later(() => others.forEach(rest), ms);
  };
  const jump = (e: HTMLElement, height = 12, delay = 0, duration = 300) => {
    if (calm.matches) return;
    body(e).animate(
      [
        { transform: "none" },
        { transform: "scale(1.1,.86)", offset: 0.18 },
        { transform: `translateY(-${height}px) scale(.94,1.07)`, offset: 0.55, easing: "ease-in" },
        { transform: "scale(1.13,.84)", offset: 0.85 },
        { transform: "none" },
      ],
      { duration, delay, easing: "ease-out" },
    );
  };
  const bubble = (e: HTMLElement, text: string, ms: number) => {
    e.querySelector(".think")?.remove();
    const b = document.createElement("span");
    b.className = text === "..." ? "think" : "think hey";
    b.textContent = text;
    const tag = e.querySelector<HTMLElement>(".tag");
    tag?.style.setProperty("visibility", "hidden");
    body(e).append(b);
    later(() => {
      b.remove();
      tag?.style.removeProperty("visibility");
    }, ms);
  };

  const drawChat = () => {
    const holder = document.createElement("div");
    const lines = logOf(game)
      .filter((m) => !muted.has(m.w))
      .map((m) => {
        holder.innerHTML = lineHtml(m.w);
        const line = holder.firstElementChild as HTMLElement;
        const text = line.matches("[data-text]") ? line : line.querySelector<HTMLElement>("[data-text]")!;
        text.textContent = m.t;
        return line;
      });
    chat.replaceChildren(...lines);
    chat.scrollTop = chat.scrollHeight;
  };

  const info = () => {
    el("name").textContent = GAMES[game]!.name;
    el("url").textContent = shelfOpen ? "Your shelf" : GAMES[game]!.host;
    el("count").textContent = countLabel(game);
    likeButton.innerHTML = heartSvg(liked.has(game));
    likeButton.setAttribute("aria-pressed", String(liked.has(game)));
    shelfButton.innerHTML = shelfIcon(liked.size);
    shelfButton.setAttribute("aria-pressed", String(shelfOpen));
  };

  async function speak(who: string, text: string) {
    const mine = token;
    const e = find(who);
    if (!e || muted.has(who)) return;
    if (who !== YOU) {
      bubble(e, "...", 950);
      await wait(950);
      if (mine !== token || muted.has(who)) return;
    }
    logOf(game).push({ w: who, t: text });
    drawChat();
    e.classList.add("talk");
    jump(e, 9);
    watch(e, 1100);
    later(() => e.classList.remove("talk"), 900);
  }

  function openShelf() {
    shelfOpen = true;
    const view = document.createElement("div");
    view.className = "shelf";
    const books = [...liked]
      .reverse()
      .map((i) => `<button type="button" data-g="${i}" aria-label="${GAMES[i]!.name}"><img src="${GAMES[i]!.cover}" alt="" decoding="sync"></button>`)
      .join("");
    view.innerHTML = `<h2>Your shelf</h2>${books ? `<div class="books">${books}</div>` : "<p>Empty</p>"}`;
    site.append(view);
    info();
  }
  function closeShelf() {
    if (!shelfOpen) return;
    shelfOpen = false;
    site.querySelector(".shelf")?.remove();
    info();
  }

  /** You jump, the ground slides under you, and you land among whoever is there. */
  async function hop(to: number) {
    if (busy) return;
    busy = true;
    const mine = ++token;
    closeShelf();
    const old = crowd();
    const width = stage.clientWidth;
    game = to;
    me.insertAdjacentHTML("beforebegin", crowdHtml(game, muted));
    const now = me.previousElementSibling as HTMLElement;
    const was = site.querySelector<HTMLElement>(":scope > div");
    site.insertAdjacentHTML("beforeend", coverHtml(game));
    const picture = site.lastElementChild as HTMLElement;
    el("url").textContent = GAMES[game]!.host;
    const size = String(scaleFor(peopleIn(game).length));

    if (!calm.matches) {
      if (old) for (const e of old.children as HTMLCollectionOf<HTMLElement>) face(e, -offset(e) / 22, -2.6);
      face(me, 3.2, -0.5);
      const slide: KeyframeAnimationOptions = {
        duration: 560,
        delay: 130,
        easing: "cubic-bezier(.5,.02,.25,1)",
        fill: "both",
      };
      body(me).animate(
        [
          { transform: "none" },
          { transform: "scale(1.26,.68)", offset: 0.14, easing: "cubic-bezier(.1,.8,.4,1)" },
          { transform: "translateY(-30px) scale(.84,1.24) rotate(7deg)", offset: 0.28, easing: "cubic-bezier(.2,.6,.5,1)" },
          { transform: "translateY(-78px) rotate(-3deg)", offset: 0.5, easing: "cubic-bezier(.5,0,.9,.4)" },
          { transform: "translateY(-3px) scale(.88,1.16) rotate(-5deg)", offset: 0.8 },
          { transform: "scale(1.32,.64)", offset: 0.87, easing: "ease-out" },
          { transform: "scale(.95,1.07)", offset: 0.95 },
          { transform: "none" },
        ],
        { duration: 860 },
      );
      now.animate([{ transform: `translateX(${width + 20}px)` }, { transform: "none" }], slide);
      old?.animate([{ transform: "none" }, { transform: `translateX(${-width - 20}px)` }], slide);
      picture.animate([{ transform: "translateX(100%)" }, { transform: "none" }], slide);
      was?.animate([{ transform: "none" }, { transform: "translateX(-100%)" }], slide);
      chat.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, fill: "forwards" });
      await wait(260);
      me.style.setProperty("--s", size);
      await wait(485);
    }

    me.style.setProperty("--s", size);
    old?.remove();
    was?.remove();
    info();
    drawChat();
    chat.getAnimations().forEach((a) => a.cancel());
    all().forEach((e) => {
      const distance = Math.abs(offset(e));
      jump(e, 3 + 260 / (distance + 26), distance * 0.9, 260);
    });
    watch(me, 1700);
    rest(me);
    busy = false;

    const who = present();
    if (!who.length) return;
    await wait(420);
    if (mine !== token) return;
    const first = find(who[0]!);
    if (!first) return;
    face(me, offset(first) < 0 ? -3 : 3);
    if (who.length === 1) {
      for (let i = 0; i < 3; i++) jump(first, 20, i * 300, 300);
      bubble(first, "someone's here!", 1500);
      await wait(1500);
      if (mine === token) void speak(who[0]!, "hi!! i thought i was the only one");
    } else {
      bubble(first, GREETINGS[game % GREETINGS.length]!, 1200);
    }
    later(() => mine === token && rest(me), 900);
  }

  const hopNext = () => void hop((game + 1) % GAMES.length);

  async function like() {
    if (liked.has(game)) {
      liked.delete(game);
      info();
      return;
    }
    liked.add(game);
    if (calm.matches) {
      info();
      return;
    }
    likeButton.innerHTML = heartSvg(true);
    likeButton.setAttribute("aria-pressed", "true");
    const cover = document.createElement("img");
    cover.src = GAMES[game]!.cover;
    cover.className = "carry";
    cover.alt = "";
    body(me).append(cover);
    jump(me, 20, 0, 420);
    watch(me, 1200);
    cover.animate(
      [{ transform: "translateY(34px) scale(.1)" }, { transform: "translateY(-8px) scale(1.1)", offset: 0.7 }, { transform: "none" }],
      { duration: 320, easing: "ease-out" },
    );
    await wait(760);
    const from = cover.getBoundingClientRect();
    const to = shelfButton.getBoundingClientRect();
    cover.style.cssText = `position:fixed;margin:0;left:${from.left}px;top:${from.top}px;bottom:auto`;
    root.append(cover);
    const flight = cover.animate(
      [
        { transform: "none" },
        { transform: `translate(${to.left + 22 - from.left - 27}px,${to.top + 22 - from.top - 17}px) scale(.35)` },
      ],
      { duration: 380, easing: "cubic-bezier(.5,0,.6,1)" },
    );
    // Rejects when cancelled by cleanup.
    await flight.finished.catch(() => undefined);
    if (signal.aborted) return;
    cover.remove();
    info();
    shelfButton.animate([{ transform: "scale(1.25)" }, { transform: "none" }], { duration: 220 });
  }

  function openPerson(name: string, opener: HTMLElement) {
    if (name === YOU || panel.querySelector(".sheet")) return;
    const sheet = document.createElement("div");
    sheet.className = "sheet";
    sheet.innerHTML = `<div role="dialog" aria-modal="true" aria-label="${name}"><div class="who ${characterClass(name)}">${characterSvg(seedOf(name))}${name}</div><button type="button" class="o" data-do="friend">Add friend</button><button type="button" class="o" data-do="mute">${muted.has(name) ? "Unmute" : "Mute"}</button><button type="button" class="o" data-do="report">Report</button></div>`;
    const behind = [...(panel.children as HTMLCollectionOf<HTMLElement>)];
    const close = () => {
      sheet.remove();
      behind.forEach((e) => (e.inert = false));
    };
    // The chat line that opened it may have been redrawn or muted away.
    const focusBack = () => (opener.isConnected ? opener : find(name))?.focus({ preventScroll: true });
    sheet.addEventListener("click", (event) => {
      const action = (event.target as Element).closest<HTMLElement>("[data-do]")?.dataset.do;
      if (!action && event.target !== sheet) return;
      close();
      if (action === "mute") {
        if (!muted.delete(name)) muted.add(name);
        find(name)?.classList.toggle("off", muted.has(name));
        drawChat();
      } else if (action === "friend") {
        const e = find(name);
        if (e) {
          bubble(e, "friends?", 1300);
          jump(e, 16);
        }
      }
      focusBack();
    });
    sheet.addEventListener("keydown", (event) => {
      if (event.key !== "Escape") return;
      close();
      focusBack();
    });
    behind.forEach((e) => (e.inert = true));
    panel.append(sheet);
    sheet.querySelector<HTMLElement>(".o")?.focus({ preventScroll: true });
  }

  /* Plays by itself until someone touches it, and only while it can be seen. */
  async function play() {
    await wait(1700);
    for (let i = 0; auto; i++) {
      while (auto && (document.hidden || !onScreen)) await wait(400);
      if (!auto) return;
      nextButton.classList.add("push");
      await wait(130);
      nextButton.classList.remove("push");
      if (!auto) return;
      hopNext();
      await wait(game === 1 || game === 7 ? 5600 : 3300);
      if (auto && !document.hidden && onScreen && i % 4 === 2) {
        void like();
        await wait(2000);
      }
    }
  }

  const stop = () => {
    auto = false;
  };
  const win = el("win");
  for (const type of ["pointerdown", "keydown", "focusin"]) win.addEventListener(type, stop, { signal });

  nextButton.addEventListener("click", hopNext, { signal });
  likeButton.addEventListener("click", () => void like(), { signal });
  shelfButton.addEventListener("click", () => (shelfOpen ? closeShelf() : openShelf()), { signal });
  site.addEventListener(
    "click",
    (event) => {
      const book = (event.target as Element).closest<HTMLElement>("[data-g]");
      if (book) void hop(Number(book.dataset.g));
    },
    { signal },
  );
  for (const area of [stage, chat]) {
    area.addEventListener(
      "click",
      (event) => {
        const person = (event.target as Element).closest<HTMLElement>("[data-n]");
        if (person) openPerson(person.dataset.n!, person);
      },
      { signal },
    );
  }
  el("say").addEventListener(
    "submit",
    async (event) => {
      event.preventDefault();
      const text = input.value.trim();
      if (!text || busy) return;
      input.value = "";
      const mine = token;
      void speak(YOU, text);
      await wait(1300);
      const who = present();
      if (mine === token && who.length) {
        void speak(who[Math.floor(Math.random() * who.length)]!, REPLIES[Math.floor(Math.random() * REPLIES.length)]!);
      }
    },
    { signal },
  );

  // Everyone looks up at the add button.
  const add = document.querySelector("[data-demo-add]");
  add?.addEventListener("pointerenter", () => [...all(), me].forEach((e) => face(e, 0, -3)), { signal });
  add?.addEventListener("pointerleave", () => [...all(), me].forEach(rest), { signal });

  const observer = new IntersectionObserver(
    (entries) => {
      onScreen = entries.at(-1)?.isIntersecting ?? false;
    },
    { threshold: 0.25 },
  );
  observer.observe(win);

  for (const g of GAMES) new Image().src = g.cover;
  chat.scrollTop = chat.scrollHeight;
  if (!calm.matches) void play();

  return () => {
    auto = false;
    controller.abort();
    timers.forEach((id) => window.clearTimeout(id));
    timers.clear();
    observer.disconnect();
    root.getAnimations({ subtree: true }).forEach((a) => a.cancel());
    root.innerHTML = initial;
  };
}
