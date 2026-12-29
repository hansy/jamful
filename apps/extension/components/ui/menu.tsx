import * as Radix from "@radix-ui/react-dropdown-menu";
import type { ReactElement, ReactNode } from "react";
import { cn } from "./cn";
import { Hint } from "./hint";
import { Check } from "./icons";

/** A menu under its button, lined up with its right edge, or its left with `align="start"`. It flips and shifts to stay on screen. */
export function Menu({
  trigger,
  width = 210,
  offset = 4,
  align = "end",
  children,
}: {
  /** A button, usually an `IconButton`. */
  trigger: ReactElement;
  /** 210 for the main menu, 150 for a friend's. */
  width?: number;
  /** Room between the button and the menu. */
  offset?: number;
  align?: "start" | "end";
  children: ReactNode;
}) {
  return (
    <Radix.Root>
      <Radix.Trigger asChild>{trigger}</Radix.Trigger>
      <Radix.Portal>
        <Radix.Content
          align={align}
          sideOffset={offset}
          collisionPadding={8}
          style={{ width }}
          className="pop z-50 max-h-(--radix-dropdown-menu-content-available-height) overflow-y-auto rounded-menu border border-line bg-raised p-1.5 text-ink shadow-pop"
        >
          {children}
        </Radix.Content>
      </Radix.Portal>
    </Radix.Root>
  );
}

const ITEM =
  "flex h-11 cursor-pointer items-center gap-3 rounded-item px-3 text-[15px] outline-none select-none data-highlighted:bg-field data-disabled:opacity-50";

export function MenuItem({
  onSelect,
  amber,
  danger,
  disabled,
  children,
}: {
  onSelect: () => void;
  amber?: boolean;
  danger?: boolean;
  disabled?: boolean;
  children: ReactNode;
}) {
  return (
    <Radix.Item className={cn(ITEM, danger && "text-danger", amber && "font-semibold text-amber")} disabled={disabled} onSelect={onSelect}>
      {children}
    </Radix.Item>
  );
}

/** A choice kept in the menu, like Visible or Hidden. The chosen one has a check. */
export function MenuChoices<T extends string>({
  value,
  onChange,
  options,
}: {
  value: T;
  onChange: (next: T) => void;
  options: { value: T; label: string; dot?: "live" | "ring"; hint?: string }[];
}) {
  return (
    <Radix.RadioGroup value={value} onValueChange={(next) => onChange(next as T)}>
      {options.map((option) => {
        const item = (
          <Radix.RadioItem key={option.value} value={option.value} className={ITEM}>
            {option.dot ? (
              <span
                className={cn(
                  "size-2.5 rounded-full",
                  option.dot === "live" ? "bg-live" : "border-2 border-muted",
                )}
              />
            ) : null}
            {option.label}
            <Radix.ItemIndicator className="ml-auto text-amber">
              <Check />
            </Radix.ItemIndicator>
          </Radix.RadioItem>
        );
        return option.hint ? (
          <Hint key={option.value} text={option.hint} side="left" width={136}>
            {item}
          </Hint>
        ) : (
          item
        );
      })}
    </Radix.RadioGroup>
  );
}

export const MenuSeparator = () => <Radix.Separator className="mx-2 my-1.5 h-px bg-line" />;
