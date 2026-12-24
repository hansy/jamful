/**
 * Markup shared by the server render and the running demo. Everything here is
 * built from fixed sample data; text a visitor types never goes through it.
 */
import { characterClass, characterSvg } from "#/lib/character-svg";

import { FRIENDS, GAMES, HISTORY, NAMES } from "./data";

export type Message = { w: string; t: string };
/** `"you"` is the visitor; every other name seeds its own character. */
export const YOU = "you";
export const seedOf = (name: string) => (name === YOU ? null : name);

export function peopleIn(game: number): string[] {
  const all = Array.from({ length: GAMES[game]!.people }, (_, k) =>
    k === 0 && FRIENDS[game] ? FRIENDS[game] : NAMES[(game * 7 + k * 5) % NAMES.length]!,
  );
  return [...new Set(all)];
}

export function historyOf(game: number): Message[] {
  const who = peopleIn(game);
  return HISTORY[game]!.map((t, k) => ({ w: who[k % who.length]!, t }));
}

/** Small crowds are drawn bigger. */
export function scaleFor(count: number): number {
  return count < 3 ? 1.8 : count < 9 ? 1.32 : 1;
}

function hash(name: string): number {
  let h = 7;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return h;
}

const FRONT = [-52, 52, -102, 102, -150, 150];
const BACK = [-26, 26, -77, 77, -127, 127, -3];

/** Positions are offsets from the middle of the stage, so no measuring is needed. */
export function crowdHtml(game: number, muted: ReadonlySet<string>): string {
  const who = peopleIn(game);
  const scale = scaleFor(who.length);
  const inFront = who.length > 8 ? 6 : 4;
  const friends = Object.values(FRIENDS);
  const people = who.map((name, k) => {
    const front = k < inFront;
    const x = scale * (front ? FRONT[k]! : BACK[(k - inFront) % BACK.length]!) + ((hash(name) % 9) - 4);
    const classes = ["c", front ? "" : "back", characterClass(name), muted.has(name) ? "off" : ""]
      .filter(Boolean)
      .join(" ");
    const tag = friends.includes(name) ? `<span class="tag">${name}</span>` : "";
    return `<button type="button" class="${classes}" data-n="${name}" data-x="${x}" aria-label="${name}" style="left:calc(50% + ${x}px);z-index:${front ? 2 : 1}"><span>${characterSvg(name)}</span>${tag}</button>`;
  });
  return `<div class="crowd" style="--s:${scale}">${people.join("")}</div>`;
}

/** A chat line with an empty bubble: the caller sets its text. */
export function lineHtml(name: string, text = ""): string {
  if (name === YOU) return `<div class="mine" data-text>${text}</div>`;
  return `<div class="m"><small>${name}</small><button type="button" class="${characterClass(name)}" data-n="${name}" aria-label="${name}">${characterSvg(name)}</button><p data-text>${text}</p></div>`;
}

export function heartSvg(filled: boolean): string {
  return `<svg width="24" height="24" viewBox="0 0 24 24" fill="${filled ? "#111" : "none"}" stroke="#111" stroke-width="2.2" stroke-linejoin="round" aria-hidden="true"><path d="M12 20.5s-8-4.8-8-10.7A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 2.8c0 5.9-8 10.7-8 10.7Z"/></svg>`;
}

export function shelfIcon(count: number): string {
  return `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#111" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true"><path d="M5 5h4v13H5zM10.5 7.5h4V18h-4zM16 6l3.5-.8L22 17.5l-3.3.7zM2 21h20"/></svg>${count ? `<em>${count}</em>` : ""}`;
}

export function coverHtml(game: number): string {
  const { cover, name } = GAMES[game]!;
  return `<div><img src="${cover}" alt="${name}"></div>`;
}

export const countLabel = (game: number) => `${peopleIn(game).length + 1} here`;

/** The first frame, before any script runs. */
export function initialHtml(): string {
  const game = GAMES[0]!;
  const you = characterSvg(null);
  const lines = historyOf(0)
    .map((m) => lineHtml(m.w, m.t))
    .join("");
  return `<div class="win" data-el="win">
<div class="bar"><i></i><i></i><i></i><div class="url" data-el="url">${game.host}</div><div class="icon me" aria-hidden="true">${you}</div></div>
<div class="split"><section class="site" data-el="site" aria-label="Game">${coverHtml(0)}</section>
<aside class="panel" data-el="panel" aria-label="Jamful">
<div class="top"><div><b data-el="name">${game.name}</b><small data-el="count">${countLabel(0)}</small></div><button type="button" class="ic" data-el="like" aria-label="Like" aria-pressed="false">${heartSvg(false)}</button><button type="button" class="ic" data-el="shelf" aria-label="Your shelf" aria-pressed="false">${shelfIcon(0)}</button></div>
<div class="stage" data-el="stage">${crowdHtml(0, new Set())}<div class="c me" data-el="me" style="left:50%;--s:${scaleFor(peopleIn(0).length)}"><span>${you}</span></div></div>
<div class="chat" data-el="chat">${lines}</div>
<form data-el="say"><input data-el="msg" aria-label="Message" placeholder="Message" maxlength="200" autocomplete="off"></form>
<button type="button" class="next" data-el="next">Next</button>
</aside></div></div>`;
}
