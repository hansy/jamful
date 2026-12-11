import { useEffect, useRef, useState, type ReactNode } from "react";
import { Presence } from "./presence";
import { Button } from "./ui";

export type ConfirmRequest = {
  /** The question, e.g. "Remove BEATBACK?". */
  title: string;
  /** One line on what is lost. */
  body?: string;
  /** Label of the button that goes ahead, e.g. "Remove". */
  action: string;
  run: () => void;
};

/**
 * A confirmation before something is removed or blocked. A bottom sheet in the
 * popup, a centred card on wider pages. Cancel has the focus, so Enter is safe.
 */
function Confirm({
  request,
  leaving,
  onCancel,
  onConfirm,
}: {
  request: ConfirmRequest;
  leaving: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onCancel();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel]);

  return (
    <div
      data-leaving={leaving}
      className="scrim fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center"
      onClick={onCancel}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-label={request.title}
        onClick={(e) => e.stopPropagation()}
        className="sheet w-full rounded-t-[24px] border-t border-line bg-raised px-5 pt-6 pb-6 sm:w-[400px] sm:rounded-[22px] sm:border"
      >
        <h2 className="font-display text-xl leading-tight font-bold break-words">{request.title}</h2>
        {request.body ? <p className="mt-2 text-sm leading-snug text-muted">{request.body}</p> : null}
        <div className="mt-5 flex gap-2">
          <Button autoFocus className="grow" onClick={onCancel}>
            Cancel
          </Button>
          <Button variant="danger" className="grow text-[15px]" onClick={onConfirm}>
            {request.action}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** `const [confirm, confirmNode] = useConfirm()`: call `confirm({...})`, render `confirmNode` once. */
export function useConfirm(): readonly [(request: ConfirmRequest) => void, ReactNode] {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  // Kept while the dialog animates out, after `request` is already cleared.
  const shown = useRef<ConfirmRequest | null>(null);
  if (request) shown.current = request;

  const node = (
    <Presence show={request != null}>
      {(leaving) =>
        shown.current ? (
          <Confirm
            request={shown.current}
            leaving={leaving}
            onCancel={() => setRequest(null)}
            onConfirm={() => {
              const r = shown.current;
              setRequest(null);
              r?.run();
            }}
          />
        ) : null
      }
    </Presence>
  );
  return [setRequest, node] as const;
}
