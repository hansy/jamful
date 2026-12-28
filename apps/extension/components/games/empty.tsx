import type { ReactNode } from "react";
import { cn } from "../ui";

/** What a tab with nothing to list shows. */
export function Empty({ icon, title, text, className, children }: { icon?: ReactNode; title: string; text?: string; className?: string; children?: ReactNode }) {
  return (
    <div className={cn("fade-in flex flex-col items-center gap-5 text-center", className ?? "pt-[110px]")}>
      {icon}
      <p className="font-display text-[22px] leading-7 font-bold">{title}</p>
      {text ? <p className="-mt-3 max-w-[380px] text-[15px] leading-[22px] text-balance text-muted">{text}</p> : null}
      {children}
    </div>
  );
}

export const NoMatches = () => <p className="pt-12 text-center text-[15px] text-muted">No matches</p>;
