import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "./cn";

const VARIANT = {
  field: "bg-field text-ink",
  amber: "bg-amber text-amber-ink",
  /** On a sheet, where `field` would not stand out. */
  raised: "bg-line text-ink",
  /** Something already done: Saved, Following, Ready. */
  soft: "bg-amber-soft text-amber",
  ghost: "bg-transparent text-ink-soft",
  danger: "bg-danger text-[#2b0b0b]",
  dangerText: "bg-field text-danger",
};

const SIZE = {
  sm: "h-10 px-4 gap-[7px] text-sm",
  md: "h-11 px-4 gap-[7px] text-sm",
  lg: "h-[46px] px-5 gap-2.5 text-[15px]",
  xl: "h-13 px-[18px] gap-[9px] text-base",
};

/** Pill button. */
export function Button({
  variant = "field",
  size = "md",
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANT; size?: keyof typeof SIZE }) {
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-full font-semibold whitespace-nowrap",
        "transition-[transform,background-color,opacity] duration-150 active:scale-[0.97]",
        SIZE[size],
        VARIANT[variant],
        className,
      )}
    />
  );
}

/**
 * The big button, a raised key that goes down when pressed: Random game, and what takes its place.
 * `set` is one that stays down: Ready. Its look is `.key` in assets/tailwind.css.
 */
export function KeyButton({
  tone = "amber",
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: "amber" | "grey" | "set" }) {
  return <button type="button" {...rest} data-tone={tone} className={cn("key", className)} />;
}

const TONE = {
  ink: "text-ink",
  muted: "text-muted",
  /** A grey circle that turns amber when `aria-pressed`: the star beside Saved. */
  field: "bg-field text-ink aria-pressed:bg-amber-soft aria-pressed:text-amber",
  /** On a picture: the star, pin and remove of a saved game. */
  cover: "bg-ground text-ink aria-pressed:text-amber",
};

const ICON_SIZE = { md: "size-11", sm: "size-10", xs: "size-8" };

/** Round icon button. Give it an `aria-label`. */
export function IconButton({
  tone = "ink",
  size = "md",
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: keyof typeof TONE; size?: keyof typeof ICON_SIZE }) {
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-full transition-transform duration-150 active:scale-[0.94]",
        ICON_SIZE[size],
        TONE[tone],
        className,
      )}
    />
  );
}

/** On/off switch, amber when on. `label` is its accessible name. */
export function Switch({
  checked,
  onChange,
  label,
  disabled,
}: {
  checked: boolean;
  onChange: (next: boolean) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        "relative h-[26px] w-11 shrink-0 rounded-full transition-colors duration-150",
        checked ? "bg-amber" : "bg-line",
      )}
    >
      <span
        className={cn(
          "absolute top-[3px] left-[3px] size-5 rounded-full bg-ink transition-transform duration-150",
          checked && "translate-x-[18px]",
        )}
      />
    </button>
  );
}

export function SectionLabel({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn("px-0.5 text-xs leading-4 font-semibold tracking-[0.08em] text-muted uppercase", className)}>
      {children}
    </div>
  );
}

/** One short error line under the control that caused it. Indented to sit under a pill field. */
export function ErrorLine({ children, className }: { children: ReactNode; className?: string }) {
  if (!children) return null;
  return (
    <p role="alert" className={cn("px-4 text-[13px] leading-[18px] text-danger", className)}>
      {children}
    </p>
  );
}

/** Text inputs. Set `aria-invalid` for the red line. */
export const FIELD =
  "h-[46px] w-full min-w-0 rounded-full border border-line bg-surface px-4 text-[15px] text-ink outline-none placeholder:text-muted focus:border-amber aria-invalid:border-danger";

/** A game's name on its picture, on its own opaque box. `large` for profile pages. Place it with `className`. */
export function NameBox({ children, large, className }: { children: ReactNode; large?: boolean; className?: string }) {
  return (
    <div
      dir="auto"
      className={cn(
        "min-w-0 truncate bg-ground text-ink",
        large
          ? "rounded-[10px] px-3.5 py-1.5 font-display text-lg leading-6 font-bold"
          : "rounded-lg px-2.5 py-1 text-sm leading-5 font-semibold",
        className,
      )}
    >
      {children}
    </div>
  );
}
