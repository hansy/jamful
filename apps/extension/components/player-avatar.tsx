import { AvatarBoundary } from "./avatar-boundary";
import { lazy, Suspense, useEffect, useState } from "react";
import { readAvatar, key } from "../avatar/storage";
const MiniAvatar = lazy(async () => ({ default: (await import("./mini-avatar")).MiniAvatar }));
export function PlayerAvatar({ moving = false }: { moving?: boolean }) {
  const [avatar, set] = useState(readAvatar);
  useEffect(() => {
    const onChange = (e: StorageEvent) => {
      if (e.key === key) set(readAvatar());
    };
    window.addEventListener("storage", onChange);
    return () => window.removeEventListener("storage", onChange);
  }, []);
  return (
    <AvatarBoundary fallback={<span aria-hidden>✦</span>}>
      <Suspense fallback={<span aria-hidden>✦</span>}>
        <MiniAvatar avatar={avatar} moving={moving} className="char me portrait" />
      </Suspense>
    </AvatarBoundary>
  );
}
