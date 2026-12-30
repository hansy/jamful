import { useEffect, useRef, useState, type ReactNode } from "react";
import { Button, IconButton } from "./basics";
import { Close } from "./icons";
import { Toaster } from "./toast";

/**
 * A modal sheet from the bottom (a card on wide pages). Escape and the backdrop close it, focus stays
 * inside and goes back after. Put `data-autofocus` on what should have focus first.
 */
export function BottomSheet({
  open,
  onClose,
  label,
  title,
  messages,
  children,
}: {
  open: boolean;
  onClose: () => void;
  /** Accessible name, when `title` is not shown. */
  label?: string;
  /** Shown at the top, with a close button, and stays there while the rest scrolls. */
  title?: string;
  /** Shows the popup's messages here too, for when something in the sheet can fail. */
  messages?: boolean;
  children: ReactNode;
}) {
  // Stays a moment after closing, to slide away.
  const [mounted, setMounted] = useState(open);
  if (open && !mounted) setMounted(true);
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    if (!mounted) return;
    const dialog = ref.current!;
    const before = document.activeElement as HTMLElement | null;
    dialog.showModal();
    dialog.querySelector<HTMLElement>("[data-autofocus]")?.focus();
    return () => {
      dialog.close();
      if (before?.isConnected) before.focus();
    };
  }, [mounted]);

  useEffect(() => {
    if (open || !mounted) return;
    const timer = setTimeout(() => setMounted(false), 150);
    return () => clearTimeout(timer);
  }, [open, mounted]);

  if (!mounted) return null;
  return (
    <dialog
      ref={ref}
      aria-label={label ?? title}
      data-leaving={!open}
      className="scrim fixed inset-0 m-0 flex size-full max-h-none max-w-none items-end justify-center bg-black/70 p-0 text-ink backdrop:bg-transparent sm:items-center"
      // Handled here, or Escape would close the whole popup.
      onKeyDown={(e) => {
        if (e.key !== "Escape") return;
        e.preventDefault();
        onClose();
      }}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => e.target === e.currentTarget && onClose()}
    >
      <div className="sheet max-h-[85%] w-full scroll-pt-13 overflow-y-auto rounded-t-[24px] border-t border-line bg-raised px-5 pt-[18px] pb-5 sm:w-[400px] sm:rounded-[24px] sm:border">
        {title ? (
          <div className="sticky -top-[18px] z-10 -mx-5 -mt-[18px] flex h-[52px] items-center gap-2 bg-raised pr-1.5 pl-5">
            <h2 className="min-w-0 flex-1 truncate text-[17px] leading-[21px] font-semibold">{title}</h2>
            <IconButton aria-label="Close" tone="muted" onClick={onClose}>
              <Close />
            </IconButton>
          </div>
        ) : null}
        {children}
      </div>
      {/* Outside the sheet, or it would slide along with it. */}
      {messages ? <Toaster /> : null}
    </dialog>
  );
}

export type ConfirmRequest = {
  /** The question, e.g. "Remove gus?". */
  title: string;
  /** One line on what is lost. */
  body?: string;
  /** Label of the button that goes ahead, e.g. "Remove". */
  action: string;
  run: () => void;
};

/** `const [confirm, confirmNode] = useConfirm()`. Cancel has the focus, so Enter is safe. */
export function useConfirm(): readonly [(request: ConfirmRequest) => void, ReactNode] {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  // Kept while the sheet slides away.
  const shown = useRef<ConfirmRequest | null>(null);
  if (request) shown.current = request;
  const current = shown.current;
  const close = () => setRequest(null);

  const node = current ? (
    <BottomSheet open={!!request} onClose={close} label={current.title}>
      <h2 className="pt-0.5 text-lg leading-[22px] font-bold break-words">{current.title}</h2>
      {current.body ? <p className="mt-1.5 text-sm leading-5 text-muted">{current.body}</p> : null}
      <div className="mt-[18px] flex gap-2">
        <Button data-autofocus variant="raised" className="flex-1" onClick={close}>
          Cancel
        </Button>
        <Button
          variant="danger"
          className="flex-1"
          onClick={() => {
            close();
            current.run();
          }}
        >
          {current.action}
        </Button>
      </div>
    </BottomSheet>
  ) : null;
  return [setRequest, node] as const;
}
