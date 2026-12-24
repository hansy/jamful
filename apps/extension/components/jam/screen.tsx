import { useEffect, useRef, type ReactNode } from "react";
import { Back } from "../icons";

export function Screen({ title, onBack, children }: { title: string; onBack: () => void; children: ReactNode }) {
  const heading = useRef<HTMLHeadingElement>(null);
  // Only when nothing inside asked for the focus itself.
  useEffect(() => {
    if (document.activeElement === document.body) heading.current?.focus({ preventScroll: true });
  }, []);
  return (
    <>
      <header className="screen-head">
        <button type="button" className="ic" aria-label="Back" onClick={onBack}>
          <Back />
        </button>
        <h1 ref={heading} tabIndex={-1}>
          {title}
        </h1>
      </header>
      <main className="screen">{children}</main>
    </>
  );
}
