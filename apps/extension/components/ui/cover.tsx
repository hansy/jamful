import { useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { getCoverObjectUrl, hostedCoverUrl } from "../../lib/covers";
import { cn } from "./cn";

/** Two-colour glow on a dark base, stable per game. */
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

/**
 * A game's picture filling its box: Jamful's own cover, else the one this browser saved, else a
 * tint with its icon or first letter. The box's size comes from `className`; `children` go on top.
 */
export function Cover({
  url,
  title,
  cover,
  coverId,
  iconUrl,
  iconSize = 56,
  className,
  children,
}: {
  url: string;
  title: string;
  cover?: string | null;
  coverId?: string | null;
  iconUrl?: string | null;
  iconSize?: number;
  className?: string;
  children?: ReactNode;
}) {
  const hosted = cover ? hostedCoverUrl(cover) : null;
  // Undefined while the saved cover is being read, so the tint does not flash into a picture.
  const [stored, setStored] = useState<string | null | undefined>(coverId ? undefined : null);
  const [broken, setBroken] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    setStored(coverId ? undefined : null);
    if (coverId) void getCoverObjectUrl(coverId).then((found) => live && setStored(found));
    return () => {
      live = false;
    };
  }, [coverId]);

  const usable = (src: string | null | undefined) => (src && !broken.includes(src) ? src : null);
  const fail = (src: string) => setBroken((list) => [...list, src]);
  const picture = usable(hosted) ?? (stored === undefined ? null : usable(stored));
  const icon = usable(iconUrl);
  const initial = title.match(/[\p{L}\p{N}]/u)?.[0]?.toUpperCase() ?? "?";

  return (
    <div className={cn("relative overflow-hidden", className)} style={tint(url || title)}>
      {picture ? (
        <img
          src={picture}
          alt=""
          loading="lazy"
          decoding="async"
          draggable={false}
          onError={() => fail(picture)}
          className="absolute inset-0 size-full object-cover"
        />
      ) : stored === undefined ? null : (
        <span aria-hidden="true" className="absolute inset-0 flex items-center justify-center">
          {icon ? (
            <img
              src={icon}
              alt=""
              draggable={false}
              onError={() => fail(icon)}
              className="rounded-[24%] object-contain"
              style={{ width: iconSize, height: iconSize }}
            />
          ) : (
            <span className="font-display leading-none font-bold text-white" style={{ fontSize: iconSize * 0.8 }}>
              {initial}
            </span>
          )}
        </span>
      )}
      {children}
    </div>
  );
}
