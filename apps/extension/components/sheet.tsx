import { useEffect, useRef, useState, type ReactNode } from "react";

/** A modal sheet from the bottom. The browser traps focus and closes it on Esc. */
export function Sheet({ label, onClose, children }: { label: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    // Older Safari does not give the focus back by itself.
    const before = document.activeElement as HTMLElement | null;
    if (!dialog.open) dialog.showModal();
    return () => {
      dialog.close();
      if (before?.isConnected) before.focus();
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={label}
      className="sheet"
      // The browser may close it on its own; a close that was followed by a reopen does not count.
      onClose={() => ref.current && !ref.current.open && onClose()}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        // Only a press on the backdrop lands on the dialog itself, above its box.
        if (e.target === e.currentTarget && e.clientY < e.currentTarget.getBoundingClientRect().top) onClose();
      }}
    >
      {children}
    </dialog>
  );
}

export type ConfirmRequest = { title: string; action: string; run: () => void };

/** `const [confirm, confirmNode] = useConfirm()`. Cancel has the focus, so Enter is safe. */
export function useConfirm(): readonly [(request: ConfirmRequest) => void, ReactNode] {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const node = request ? (
    <Sheet label={request.title} onClose={() => setRequest(null)}>
      <h2 className="mb-4 text-lg font-bold break-words">{request.title}</h2>
      <div className="flex gap-2">
        <button type="button" autoFocus className="btn flex-1" onClick={() => setRequest(null)}>
          Cancel
        </button>
        <button
          type="button"
          className="btn solid flex-1"
          onClick={() => {
            setRequest(null);
            request.run();
          }}
        >
          {request.action}
        </button>
      </div>
    </Sheet>
  ) : null;
  return [setRequest, node] as const;
}
