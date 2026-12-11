import { useEffect, useState, type ReactNode } from "react";

/**
 * Renders `children` while `show` is true and for `ms` afterwards, passing
 * `leaving = true` during that tail so the element can play its exit animation.
 */
export function Presence({
  show,
  ms = 150,
  children,
}: {
  show: boolean;
  ms?: number;
  children: (leaving: boolean) => ReactNode;
}) {
  const [mounted, setMounted] = useState(show);
  useEffect(() => {
    if (show) {
      setMounted(true);
      return;
    }
    const t = window.setTimeout(() => setMounted(false), ms);
    return () => window.clearTimeout(t);
  }, [show, ms]);
  if (!show && !mounted) return null;
  return <>{children(!show)}</>;
}
