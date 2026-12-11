import { Person } from "./icons";
import { initialFor, slotFor } from "./format";
import { cn } from "../lib/utils";

/** Letter avatar on a stable colour. `status` draws the presence dot on its corner. */
export function Avatar({
  name,
  size = 38,
  status,
  muted,
  className,
}: {
  name: string | null;
  size?: number;
  status?: "live" | "away" | null;
  muted?: boolean;
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex shrink-0 items-center justify-center rounded-full font-semibold",
        muted ? "bg-offline text-muted" : "text-ink",
        className,
      )}
      style={{
        width: size,
        height: size,
        fontSize: Math.round(size * 0.4),
        background: muted ? undefined : name ? `var(--color-avatar-${slotFor(name)})` : "var(--color-offline)",
      }}
    >
      {name ? initialFor(name) : <Person size={Math.round(size * 0.6)} className="text-muted" />}
      {status ? (
        <span
          className={cn(
            "absolute -right-px -bottom-px size-2.5 rounded-full border-2 border-ground",
            status === "live" ? "bg-live" : "bg-away",
          )}
        />
      ) : null}
    </span>
  );
}
