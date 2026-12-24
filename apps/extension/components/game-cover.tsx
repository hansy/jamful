import { useEffect, useState } from "react";
import { curatedCoverUrl, findRegistryGame } from "../lib/bundled-games";
import { getCoverObjectUrl } from "../lib/covers";

/** The hosted cover of a registry game, or null. */
export function hostedCover(url: string): string | null {
  const game = findRegistryGame(url);
  return game ? curatedCoverUrl(game) : null;
}

/** A liked game's picture: its stored cover, else the hosted one, else its icon or first letter. */
export function GameCover({
  coverId,
  url,
  title,
  iconUrl,
}: {
  coverId: string | null;
  url: string;
  title: string;
  iconUrl: string | null;
}) {
  // Undefined while the stored cover is being read, so nothing else is fetched meanwhile.
  const [stored, setStored] = useState<string | null | undefined>(coverId ? undefined : null);
  const [broken, setBroken] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    setStored(coverId ? undefined : null);
    if (coverId) void getCoverObjectUrl(coverId).then((u) => live && setStored(u));
    return () => {
      live = false;
    };
  }, [coverId]);

  const usable = (src: string | null) => (src && !broken.includes(src) ? src : null);
  const fail = (src: string) => setBroken((list) => [...list, src]);
  const picture = stored === undefined ? null : (stored ?? usable(hostedCover(url)));
  const icon = usable(iconUrl);

  return (
    <span className="relative grid aspect-[16/10] w-full place-items-center overflow-hidden rounded-t-[5px] bg-pale">
      {picture ? (
        <img
          src={picture}
          alt=""
          loading="lazy"
          draggable={false}
          onError={() => fail(picture)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : stored === undefined ? null : icon ? (
        <img src={icon} alt="" draggable={false} onError={() => fail(icon)} className="size-10 object-contain" />
      ) : (
        <span aria-hidden="true" className="text-3xl font-bold">
          {[...title.trim()][0]?.toUpperCase() ?? "?"}
        </span>
      )}
    </span>
  );
}
