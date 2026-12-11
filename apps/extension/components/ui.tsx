import type { ButtonHTMLAttributes } from "react";
import { cn } from "../lib/utils";

type Variant = "amber" | "field" | "ghost" | "danger";

const VARIANT: Record<Variant, string> = {
  amber: "bg-amber text-amber-ink",
  field: "bg-field text-ink",
  ghost: "bg-transparent text-ink-soft",
  danger: "bg-danger text-[#2b0b0b]",
};

/** Pill button. 44 px tall unless `className` says otherwise. */
export function Button({
  variant = "field",
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant }) {
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        "inline-flex h-11 shrink-0 items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold",
        "transition-[transform,background-color,opacity] duration-150 active:scale-[0.97]",
        VARIANT[variant],
        className,
      )}
    />
  );
}

/** Round 44 px icon button. */
export function IconButton({ className, ...rest }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...rest}
      className={cn(
        "flex size-11 shrink-0 items-center justify-center rounded-full text-ink transition-transform duration-150 active:scale-[0.94]",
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

export function SectionLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("px-0.5 text-xs font-semibold tracking-[0.08em] text-muted uppercase", className)}>
      {children}
    </div>
  );
}

/** One short error line under the control that caused it. */
export function ErrorLine({ children, className }: { children: React.ReactNode; className?: string }) {
  if (!children) return null;
  return (
    <p role="alert" className={cn("px-4 text-[13px] leading-snug text-danger", className)}>
      {children}
    </p>
  );
}

export const FIELD =
  "h-[46px] w-full min-w-0 rounded-full border border-line bg-surface px-4 text-[15px] text-ink outline-none placeholder:text-away focus:border-amber";

/** A game's name inside its thumbnail, on its own opaque box. Position and size come from `className`. */
export function NameBox({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div className={cn("absolute truncate rounded-[8px] bg-ground font-semibold text-ink", className)}>{children}</div>
  );
}
