/** The extension's buttons and message, as much as the website needs of them. */
import { useRef, useState, useSyncExternalStore, type ButtonHTMLAttributes, type ReactNode } from "react";

const VARIANT = {
  field: "bg-field text-ink",
  amber: "bg-amber text-amber-ink",
  /** Already done: Following. */
  soft: "bg-amber-soft text-amber",
};

const BUTTON =
  "inline-flex h-11 shrink-0 items-center justify-center gap-[7px] rounded-full px-5 text-sm font-semibold whitespace-nowrap no-underline transition-transform active:scale-[0.97]";

export const buttonClass = (variant: keyof typeof VARIANT = "field", more = "") =>
  `${BUTTON} ${VARIANT[variant]} ${more}`;

export function Button({
  variant,
  className,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANT }) {
  return <button type="button" {...rest} className={buttonClass(variant, className)} />;
}

function Svg({ size, children, stroke = 2 }: { size: number; children: ReactNode; stroke?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={stroke}
      strokeLinecap="round"
      strokeLinejoin="round"
      className="shrink-0"
    >
      {children}
    </svg>
  );
}

export const CheckIcon = ({ size = 15 }) => (
  <Svg size={size} stroke={2.6}>
    <path d="M5 12.5l4.5 4.5L19 7.5" />
  </Svg>
);
export const CloseIcon = ({ size = 28 }) => (
  <Svg size={size} stroke={2.4}>
    <path d="M6 6l12 12M18 6 6 18" />
  </Svg>
);
export const PlayIcon = () => (
  <Svg size={14}>
    <path fill="currentColor" stroke="none" d="M7 4.5v15l12.5-7.5L7 4.5Z" />
  </Svg>
);
export const StarIcon = () => (
  <Svg size={28} stroke={1.8}>
    <path d="M12 3.3l2.7 5.5 6 .9-4.35 4.25 1.03 6L12 17.1l-5.38 2.85 1.03-6L3.3 9.7l6-.9L12 3.3Z" />
  </Svg>
);

export function Logo({ size }: { size: number }) {
  return (
    <svg aria-hidden="true" width={size} height={size} viewBox="0 0 64 64" className="shrink-0">
      <rect width="64" height="64" rx="16" fill="#f5a524" />
      <rect x="9" y="19" width="46" height="27" rx="13.5" fill="#1a1205" />
      <rect x="17" y="30" width="13" height="5" rx="1.5" fill="#f5a524" />
      <rect x="21" y="26" width="5" height="13" rx="1.5" fill="#f5a524" />
      <circle cx="40" cy="29.5" r="3" fill="#f5a524" />
      <circle cx="46.5" cy="35.5" r="3" fill="#f5a524" />
    </svg>
  );
}

let message: { text: string; id: number } | null = null;
let timer: ReturnType<typeof setTimeout> | undefined;
let count = 0;
const listeners = new Set<() => void>();

function show(next: typeof message) {
  message = next;
  listeners.forEach((listener) => listener());
}

/** The short message after an action. One at a time. */
export function toast(text: string) {
  clearTimeout(timer);
  show({ text, id: ++count });
  timer = setTimeout(() => show(null), 5000);
}

export const dismissToast = () => show(null);

export function Toaster() {
  const shown = useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    () => message,
    () => null,
  );
  // The live region is always there, so a new message is read out.
  return (
    <div role="status" className="fixed bottom-6 left-1/2 z-40 w-max max-w-[90vw] -translate-x-1/2">
      {shown ? (
        <div
          key={shown.id}
          className="rise flex min-h-11 items-center rounded-full border border-line bg-raised px-4 py-2 text-sm font-semibold shadow-pop"
        >
          {shown.text}
        </div>
      ) : null}
    </div>
  );
}

/** True while something was asked and not answered, so it can't be asked twice. */
export function useBusy() {
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  async function run(task: () => Promise<unknown>) {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    try {
      await task();
    } finally {
      running.current = false;
      setBusy(false);
    }
  }
  return [busy, run] as const;
}
