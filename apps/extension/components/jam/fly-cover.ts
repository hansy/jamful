/** Liking: your character holds the game's cover up, then it flies to the shelf. */
import { hostedCover } from "../game-cover";

export function flyToShelf(me: Element, shelf: Element, game: { url: string; title: string }): () => void {
  const src = hostedCover(game.url);
  const card = document.createElement(src ? "img" : "div");
  card.className = "carry";
  card.setAttribute("aria-hidden", "true");
  const letter = [...game.title.trim()][0]?.toUpperCase() ?? "";
  if (card instanceof HTMLImageElement) {
    card.src = src!;
    card.alt = "";
  } else {
    card.textContent = letter;
  }
  const from = me.getBoundingClientRect();
  const to = shelf.getBoundingClientRect();
  const left = from.left + from.width / 2 - 27;
  const top = Math.max(2, from.top - 37);
  card.style.left = `${left}px`;
  card.style.top = `${top}px`;
  document.body.append(card);

  const dx = to.left + to.width / 2 - 27 - left;
  const dy = to.top + to.height / 2 - 17 - top;
  const flight = card.animate(
    [
      { transform: "translateY(34px) scale(.1)", easing: "ease-out" },
      { transform: "translateY(-8px) scale(1.1)", offset: 0.2 },
      { transform: "none", offset: 0.28 },
      { transform: "none", offset: 0.7, easing: "cubic-bezier(.5,0,.6,1)" },
      { transform: `translate(${dx}px, ${dy}px) scale(.35)` },
    ],
    { duration: 1100, fill: "forwards" },
  );
  flight.onfinish = () => {
    card.remove();
    shelf.animate([{ transform: "scale(1.25)" }, { transform: "none" }], { duration: 220 });
  };
  return () => {
    flight.cancel();
    card.remove();
  };
}
