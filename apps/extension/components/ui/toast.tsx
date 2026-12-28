import { useEffect, useState, useSyncExternalStore } from "react";
import { cn } from "./cn";

/** The short message after an action (DESIGN.md "Messages"). */
export type ToastMessage = { message: string; action?: { label: string; run: () => void } };

let current: (ToastMessage & { id: number }) | null = null;
let count = 0;
const listeners = new Set<() => void>();

function set(next: typeof current) {
  current = next;
  listeners.forEach((listener) => listener());
}
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

/** One at a time: a new one replaces the old. */
export function toast(message: string, action?: ToastMessage["action"]) {
  set({ id: ++count, message, action });
}
export const dismissToast = () => set(null);

const SHOWN_MS = 5000;

/**
 * Render once per page. In the popup it spans the width, `bottom` px up (186 on Home, above the squad
 * line). On full pages (`page`) it is a centred pill, at the bottom of the window or of the box it is `inside`.
 */
export function Toaster({ page, bottom = page ? 24 : 16, inside }: { page?: boolean; bottom?: number; inside?: boolean }) {
  const shown = useSyncExternalStore(subscribe, () => current, () => null);
  const [held, setHeld] = useState(false);

  useEffect(() => setHeld(false), [shown?.id]);
  useEffect(() => {
    if (!shown || held) return;
    const timer = setTimeout(dismissToast, SHOWN_MS);
    return () => clearTimeout(timer);
  }, [shown, held]);

  // By keyboard the button is a long way off, so the usual keys for undoing press it.
  const action = shown?.action;
  useEffect(() => {
    if (action?.label !== "Undo") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "z" || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
      if ((e.target as Element).closest?.("input, textarea")) return;
      e.preventDefault();
      dismissToast();
      action.run();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [action]);

  // The live region is always there, so a new message is read out.
  return (
    <div role="status" className={cn("z-40", inside ? "absolute" : "fixed", page ? "left-1/2 w-max max-w-[90vw] -translate-x-1/2" : "inset-x-4")} style={{ bottom }}>
      {shown ? (
        <div
          key={shown.id}
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
          className="toast flex min-h-11 items-center rounded-full border border-line bg-raised px-4 text-sm font-semibold text-ink shadow-pop"
        >
          <span className="min-w-0 flex-1 py-2">{shown.message}</span>
          {shown.action ? (
            <button
              type="button"
              className="-mr-2 ml-6 h-10 shrink-0 rounded-full px-2 text-amber"
              onClick={() => {
                const { run } = shown.action!;
                dismissToast();
                run();
              }}
            >
              {shown.action.label}
            </button>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
