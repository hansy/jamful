import { Component, useEffect, useState, type ReactNode } from "react";
import { retrying } from "@jamful/avatar/retry";
import type { UserPreview } from "@jamful/shared";

type Art = typeof import("#/components/avatar-art").default;

/** Only ever drawn in the browser, so the server build leaves the 3D code out. */
let loading: Promise<Art> | undefined;
function loadArt(): Promise<Art> {
  if (import.meta.env.SSR) return new Promise(() => undefined);
  // The 3D engine is asked for at the same time, not once the code that uses it has arrived.
  void import("@jamful/avatar/engine").catch(() => undefined);
  return (loading ??= retrying(() => import("#/components/avatar-art")).then(
    (module) => module.default,
    (error) => {
      loading = undefined;
      throw error;
    },
  ));
}
// Started with the page, not when the profile has been read.
if (!import.meta.env.SSR) void loadArt().catch(() => undefined);

/** A quiet circle where someone will stand. With `person`, for someone who can't be drawn. */
function Circle({ person, className = "" }: { person?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={`absolute inset-0 flex items-center justify-center rounded-full bg-surface text-muted ${className}`}>
      {person ? (
        <svg width="60%" height="60%" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round">
          <circle cx="12" cy="9" r="3.6" />
          <path d="M5.5 19.5c1-3 3.5-4.5 6.5-4.5s5.5 1.5 6.5 4.5" />
        </svg>
      ) : null}
    </span>
  );
}

/** Drawing someone must never take the page down. */
class Safe extends Component<{ children: ReactNode }, { broken: boolean }> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  render() {
    return this.state.broken ? <Circle person /> : this.props.children;
  }
}

/** Someone as their avatar, holding their gear. A green dot while they are playing. */
export function Person({ user, size, playing }: { user: UserPreview; size: number; playing?: boolean }) {
  const [art, setArt] = useState<{ Art: Art | null }>();
  useEffect(() => {
    let live = true;
    void loadArt().then(
      (Art) => live && setArt({ Art }),
      () => live && setArt({ Art: null }),
    );
    return () => {
      live = false;
    };
  }, []);
  return (
    <span className="relative block shrink-0" style={{ width: size, height: size }}>
      <span className="peer block">
        {art?.Art ? (
          <Safe key={user.id}>
            <art.Art id={user.id} packed={user.avatar} size={size} />
          </Safe>
        ) : art ? (
          <Circle person />
        ) : null}
      </span>
      {/* There until they are: a canvas has no width before its picture, and a placeholder is an svg. */}
      {art?.Art === null ? null : <Circle className="peer-has-[canvas:not([width='0'])]:hidden peer-has-[svg]:hidden" />}
      {playing ? (
        <span
          role="img"
          aria-label="Playing"
          className="absolute right-0.5 bottom-0.5 size-4 rounded-full border-[3px] border-ground bg-live"
        />
      ) : null}
    </span>
  );
}
