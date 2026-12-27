import * as Tooltip from "@radix-ui/react-tooltip";
import type { ReactElement, ReactNode } from "react";

/** A few words shown after resting the pointer on its child, or on reaching it by keyboard. */
export function Hint({
  text,
  side = "top",
  delay = 300,
  width = 220,
  stays,
  children,
}: {
  text: ReactNode;
  side?: "top" | "right" | "bottom" | "left";
  delay?: number;
  /** Widest it may get, in px. */
  width?: number;
  /** Clicking the child does not put it away. For one that is there only to show this. */
  stays?: boolean;
  children: ReactElement;
}) {
  return (
    <Tooltip.Provider delayDuration={delay} skipDelayDuration={0} disableHoverableContent>
      <Tooltip.Root>
        <Tooltip.Trigger
          asChild
          onPointerDown={stays ? (e) => e.preventDefault() : undefined}
          onClick={stays ? (e) => e.preventDefault() : undefined}
        >
          {children}
        </Tooltip.Trigger>
        <Tooltip.Portal>
          <Tooltip.Content
            side={side}
            sideOffset={8}
            collisionPadding={8}
            onPointerDownOutside={stays ? (e) => e.preventDefault() : undefined}
            style={{ maxWidth: width }}
            className="pop pointer-events-none z-[60] rounded-item border border-line bg-raised px-3 py-2 text-[13px] leading-snug font-medium break-words text-ink shadow-pop"
          >
            {text}
          </Tooltip.Content>
        </Tooltip.Portal>
      </Tooltip.Root>
    </Tooltip.Provider>
  );
}
