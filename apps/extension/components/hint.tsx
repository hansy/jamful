import * as Tooltip from "@radix-ui/react-tooltip";
import { useState, type ReactElement, type ReactNode } from "react";
import { Help } from "./icons";

/** One plain sentence shown after resting the pointer on (or focusing) its child. */
export function Hint({
  text,
  side = "top",
  delay = 1000,
  width = 220,
  children,
}: {
  text: string;
  side?: "top" | "right" | "bottom" | "left";
  delay?: number;
  /** Widest the bubble may get, in px. */
  width?: number;
  children: ReactElement;
}) {
  return (
    <Tooltip.Provider delayDuration={delay} skipDelayDuration={0}>
      <Tooltip.Root>
        <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side={side}
            sideOffset={8}
            collisionPadding={8}
            style={{ maxWidth: width }}
            className="pop z-[60] rounded-item border border-line bg-raised px-3 py-2 text-[13px] leading-snug text-ink shadow-pop"
          >
            {text}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}

/** A small "?" button that shows a short note on hover, focus or click. The note may hold a link. */
export function HelpHint({
  children,
  label,
  side = "bottom",
  width = 250,
}: {
  children: ReactNode;
  /** Accessible name of the button, e.g. "About play stats". */
  label: string;
  side?: "top" | "right" | "bottom" | "left";
  width?: number;
}) {
  const [open, setOpen] = useState(false);
  return (
    <Tooltip.Provider delayDuration={150} skipDelayDuration={0}>
      <Tooltip.Root open={open} onOpenChange={setOpen}>
        <Tooltip.Trigger asChild>
          <button
            type="button"
            aria-label={label}
            // A tooltip normally closes when its trigger is pressed. Here a press opens it,
            // so it also works without a pointer to hover with.
            onPointerDown={(e) => e.preventDefault()}
            onClick={(e) => {
              e.preventDefault();
              setOpen(true);
            }}
            className="flex size-8 shrink-0 items-center justify-center rounded-full text-muted"
          >
            <Help />
          </button>
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side={side}
            sideOffset={4}
            collisionPadding={10}
            style={{ maxWidth: width }}
            className="pop z-[60] rounded-item border border-line bg-raised px-3 py-2 text-[13px] leading-snug text-ink shadow-pop"
          >
            {children}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
