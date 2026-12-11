import * as Tooltip from "@radix-ui/react-tooltip";
import type { ReactElement } from "react";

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
