import { useEffect, useState } from "react";

/** Where focus should go once the grid has changed under it. */
export type FocusRequest = { key: string; act: string };

/**
 * After a tile leaves or moves, put focus back on the same control of the tile now in its place.
 * The grid draws `request.key` wherever it is.
 */
export function useFocusRequest() {
  const [request, setRequest] = useState<FocusRequest | null>(null);
  useEffect(() => {
    if (!request) return;
    const tile = document.querySelector(`[data-key="${CSS.escape(request.key)}"]`);
    const target = tile?.querySelector<HTMLElement>(`[data-act="${request.act}"]`);
    if (!target) return;
    target.focus({ preventScroll: true });
    tile!.scrollIntoView({ block: "nearest" });
    setRequest(null);
  });
  return [request, setRequest] as const;
}

/** True when a tile's control has focus, as it does after a key press or a click on it. */
export const hasFocusInTile = () => !!document.activeElement?.closest("[data-key]");
