import { useState, type CSSProperties } from "react";
import { useCoverUrl } from "../lib/hooks";
import { hashString, initialFor } from "./format";
import { cn } from "../lib/utils";

/** Two-colour glow on a dark base, stable per game. Stands in until a game has a cover image. */
function placeholderStyle(seed: string): CSSProperties {
  const hash = hashString(seed.toLowerCase());
  const a = hash % 360;
  const b = (a + 35 + ((hash >> 4) % 70)) % 360;
  return {
    background: [
      `radial-gradient(120% 95% at 0% 0%, oklch(0.63 0.19 ${a}) 0%, transparent 62%)`,
      `radial-gradient(115% 105% at 100% 100%, oklch(0.52 0.2 ${b}) 0%, transparent 64%)`,
      `oklch(0.25 0.06 ${a})`,
    ].join(", "),
  };
}

/**
 * A game's cover filling its box: the stored image, otherwise a generated
 * placeholder with the favicon (or the first letter) in the middle.
 */
export function Cover({
  coverId,
  iconUrl,
  title,
  seed,
  iconSize = 56,
  imageUrl,
  className,
  children,
}: {
  /** A hosted image to show when there is no stored cover. Loaded lazily; the placeholder shows if it fails. */
  imageUrl?: string | null;
  coverId: string | null | undefined;
  iconUrl: string | null | undefined;
  title: string;
  seed: string;
  iconSize?: number;
  className?: string;
  children?: React.ReactNode;
}) {
  const stored = useCoverUrl(coverId);
  const [imageBroken, setImageBroken] = useState(false);
  const [iconBroken, setIconBroken] = useState(false);
  const coverUrl = stored ?? (imageUrl && !imageBroken ? imageUrl : null);
  const initial = initialFor(title);
  return (
    <div className={cn("relative overflow-hidden", className)} style={placeholderStyle(seed)}>
      {coverUrl ? (
        <img
          src={coverUrl}
          alt=""
          loading="lazy"
          decoding="async"
          onError={() => {
            if (!stored) setImageBroken(true);
          }}
          className="size-full object-cover"
          draggable={false}
        />
      ) : (
        <>
          <span
            aria-hidden="true"
            className="pointer-events-none absolute -right-[4%] -bottom-[34%] font-display leading-none font-bold text-white/10 select-none"
            style={{ fontSize: iconSize * 3.4 }}
          >
            {initial}
          </span>
          <div className="relative flex size-full items-center justify-center">
            {iconUrl && !iconBroken ? (
              <img
                src={iconUrl}
                alt=""
                width={iconSize}
                height={iconSize}
                onError={() => setIconBroken(true)}
                className="rounded-[24%] bg-black/25 object-contain p-[6%] shadow-[0_6px_18px_rgb(0_0_0/0.35)]"
                style={{ width: iconSize, height: iconSize }}
                draggable={false}
              />
            ) : (
              <span
                className="font-display leading-none font-bold text-white drop-shadow-[0_2px_10px_rgb(0_0_0/0.35)]"
                style={{ fontSize: iconSize * 0.8 }}
              >
                {initial}
              </span>
            )}
          </div>
        </>
      )}
      {children}
    </div>
  );
}
