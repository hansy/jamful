import { useState, type CSSProperties, type MouseEvent } from "react";
import type { FeedGame, SharedGame } from "@jamful/shared";

import { Button, PlayIcon } from "#/components/ui";
import { send, type ExtensionState } from "#/lib/extension";

/** Two-colour glow on a dark base, stable per game. The same as in the extension. */
function tint(seed: string): CSSProperties {
  let hash = 0;
  for (const c of seed.toLowerCase()) hash = (Math.imul(hash, 31) + c.charCodeAt(0)) >>> 0;
  const a = hash % 360;
  const b = (a + 35 + ((hash >>> 4) % 70)) % 360;
  return {
    background: [
      `radial-gradient(120% 95% at 0% 0%, oklch(0.63 0.19 ${a}) 0%, transparent 62%)`,
      `radial-gradient(115% 105% at 100% 100%, oklch(0.52 0.2 ${b}) 0%, transparent 64%)`,
      `oklch(0.25 0.06 ${a})`,
    ].join(", "),
  };
}

/** A cover, or a tint with the game's first letter. */
function Cover({ url, title, cover, className }: { url: string; title: string; cover: string | null; className: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  const src = cover && cover !== broken ? `/covers/${encodeURIComponent(cover)}` : null;
  return (
    <span className={`relative block overflow-hidden ${className}`} style={tint(url)}>
      {src ? (
        <img
          src={src}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => setBroken(cover)}
          // It may have failed before the page was ready to hear about it.
          ref={(img) => void (img?.complete && !img.naturalWidth && setBroken(cover))}
          className="absolute inset-0 size-full object-cover"
        />
      ) : (
        <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center font-display text-5xl font-bold text-white">
          {title.match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase() ?? "?"}
        </span>
      )}
    </span>
  );
}

const isWebAddress = (url: string) => /^https?:\/\//i.test(url);

/** Through the extension, so Jamful knows which game the new tab is on. */
async function playThroughJamful(url: string, title: string) {
  const reply = await send({ type: "jamful:play", url, title }, 4000);
  if (!reply?.ok) window.open(url, "_blank", "noopener,noreferrer");
}

export function GameGrid({ games, extension }: { games: SharedGame[]; extension: ExtensionState }) {
  function press(event: MouseEvent, game: SharedGame) {
    // Without Jamful, and for "open in new window" and the like, it is a plain link.
    if (extension !== "here" || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    void playThroughJamful(game.url, game.title);
  }
  return (
    <ul className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-6 md:grid-cols-3">
      {games.map((game) => (
        <li key={game.url} className="tile min-w-0">
          <a
            href={isWebAddress(game.url) ? game.url : undefined}
            target="_blank"
            rel="noopener noreferrer"
            title={game.title}
            onClick={(event) => press(event, game)}
            className="relative block rounded-card -outline-offset-2"
          >
            <Cover url={game.url} title={game.title} cover={game.cover} className="aspect-[16/10] rounded-card" />
            <span
              dir="auto"
              className="absolute bottom-2.5 left-2.5 max-w-[calc(100%-20px)] truncate rounded-[10px] bg-ground px-3.5 py-1.5 font-display text-lg leading-6 font-bold"
            >
              {game.title}
            </span>
          </a>
        </li>
      ))}
    </ul>
  );
}

/** What a friend is playing, large at the top. */
export function PlayingCard({ game }: { game: FeedGame }) {
  const address = URL.parse(game.url)?.hostname.replace(/^www\./, "");
  return (
    <section className="flex flex-col gap-3.5 rounded-card bg-surface p-3.5 md:flex-row md:items-center md:gap-5">
      <Cover
        url={game.url}
        title={game.name}
        cover={game.cover}
        className="aspect-video w-full shrink-0 rounded-xl md:h-36 md:w-64"
      />
      <div className="min-w-0 flex-1">
        <div className="text-sm leading-5 font-semibold text-live">Playing</div>
        <h2 dir="auto" title={game.name} className="truncate font-display text-[26px] leading-[34px] font-bold">
          {game.name}
        </h2>
        <div className="truncate text-sm leading-5 text-muted">{address}</div>
      </div>
      <Button className="h-12! px-6 text-[15px]! md:mr-2.5" onClick={() => void playThroughJamful(game.url, game.name)}>
        <PlayIcon />
        Play
      </Button>
    </section>
  );
}
