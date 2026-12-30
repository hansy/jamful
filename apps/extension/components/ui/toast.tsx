import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "./cn";
import { Close } from "./icons";

/** A short message (DESIGN.md "Messages"), with one button at most. */
export type ToastMessage = { message: string; action?: { label: string; run: () => void } };
type Shown = ToastMessage & { id: number; failed?: boolean; close?: () => void };

/** After something was done. One at a time: a new one replaces the old. */
let current: Shown | null = null;
/** A problem that is still there (`useProblem`). It waits while there is a `current`. */
let problem: Shown | null = null;
let count = 0;
const listeners = new Set<() => void>();

const changed = () => listeners.forEach((listener) => listener());
function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => void listeners.delete(listener);
}

export function toast(message: string, action?: ToastMessage["action"]) {
  current = { id: ++count, message, action };
  changed();
}
/** Something did not work. It goes as soon as something else is tried (`dismissFailure`). */
export function toastFailure(message: string, action?: ToastMessage["action"]) {
  current = { id: ++count, message, action, failed: true };
  changed();
}
export function dismissFailure() {
  if (current?.failed) dismissToast();
}
export function dismissToast() {
  current = null;
  changed();
}

const closedKey = (name: string) => `jamful:closed:${name}`;

/**
 * Shows `message` while there is a problem, with a button to try again. Closing it is remembered on this browser
 * until the problem is over, so it never comes back for the same one.
 *
 * `state`: "there" shows it, "over" forgets that it was closed, and null does neither.
 */
export function useProblem(name: string, state: "there" | "over" | null, message: string, again: () => Promise<unknown>) {
  const [closed, setClosed] = useState(() => localStorage.getItem(closedKey(name)) != null);
  const [trying, setTrying] = useState(false);
  const retry = useRef(again);
  retry.current = again;

  useEffect(() => {
    if (state !== "over") return;
    localStorage.removeItem(closedKey(name));
    setClosed(false);
  }, [name, state]);

  const shown = state === "there" && !closed && !trying;
  useEffect(() => {
    if (!shown) return;
    const mine: Shown = {
      id: ++count,
      message,
      action: {
        label: "Try again",
        run: () => {
          setTrying(true);
          const done = () => setTrying(false);
          void retry.current().then(done, done);
        },
      },
      close: () => {
        localStorage.setItem(closedKey(name), "1");
        setClosed(true);
      },
    };
    problem = mine;
    changed();
    return () => {
      if (problem !== mine) return;
      problem = null;
      changed();
    };
  }, [shown, name, message]);
}

const SHOWN_MS = 5000;

/**
 * Render once per page, and again in a sheet that shows messages of its own (`BottomSheet`'s `messages`), which
 * covers the page's. In the popup it lies over the header, next to the Back button if there is one (`back`). On full
 * pages (`page`) it is a centred pill, at the bottom of the window or of the box it is `inside`.
 */
export function Toaster({ page, bottom = 24, inside, back }: { page?: boolean; bottom?: number; inside?: boolean; back?: boolean }) {
  const shown = useSyncExternalStore(subscribe, () => current ?? problem, () => null);
  const [held, setHeld] = useState(false);

  useEffect(() => setHeld(false), [shown?.id]);
  useEffect(() => {
    // A problem stays until it is closed or over.
    if (!shown || shown.close || held) return;
    const timer = setTimeout(dismissToast, SHOWN_MS);
    return () => clearTimeout(timer);
  }, [shown, held]);

  // By keyboard the button is a long way off, so the usual keys for undoing press it.
  const action = shown?.action;
  useEffect(() => {
    if (action?.label !== "Undo") return;
    const onKey = (e: KeyboardEvent) => {
      // With two of these on the page, the other one took it.
      if (e.defaultPrevented) return;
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
    <div
      role="status"
      className={cn(
        "z-40",
        inside ? "absolute" : "fixed",
        page ? "left-1/2 w-max max-w-[90vw] -translate-x-1/2" : "top-[9px] right-4 [--toast-from:-14px]",
        !page && (back ? "left-[60px]" : "left-4"),
      )}
      style={page ? { bottom } : undefined}
    >
      {shown ? (
        <div
          key={shown.id}
          onPointerEnter={() => setHeld(true)}
          onPointerLeave={() => setHeld(false)}
          onFocus={() => setHeld(true)}
          onBlur={() => setHeld(false)}
          className="toast flex min-h-[46px] items-center rounded-full border border-line bg-raised pr-0.5 pl-4 text-sm font-semibold text-ink shadow-pop"
        >
          <span className="min-w-0 flex-1 py-2 text-balance">{shown.message}</span>
          {shown.action ? (
            <button
              type="button"
              className="ml-4 h-11 shrink-0 rounded-full px-1.5 text-amber"
              onClick={() => {
                const { run } = shown.action!;
                if (!shown.close) dismissToast();
                run();
              }}
            >
              {shown.action.label}
            </button>
          ) : null}
          <button
            type="button"
            aria-label="Close"
            className={cn("flex size-11 shrink-0 items-center justify-center rounded-full text-muted hover:text-ink", !shown.action && "ml-3")}
            onClick={shown.close ?? dismissToast}
          >
            <Close />
          </button>
        </div>
      ) : null}
    </div>
  );
}
