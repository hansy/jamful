import { useCallback, useEffect, useRef, useState } from "react";
import { userFriendlyError } from "../../lib/user-facing-errors";
import { toast } from "../ui";

export type Run = <T>(
  key: string,
  start: () => Promise<T>,
  /** Instead of a message at the bottom. */
  failed?: (error: unknown) => void,
) => Promise<T | undefined>;

export const showError = (error: unknown) => toast(userFriendlyError(error, "Something went wrong. Try again."));

/**
 * `const [busy, run] = useWork()`. One thing at a time per key: pressing again while it is under way
 * does nothing. `start` is called right away, still inside the click, and `run` never rejects.
 */
export function useWork(): readonly [(key: string) => boolean, Run] {
  const [working, setWorking] = useState<ReadonlySet<string>>(new Set());
  const started = useRef(new Set<string>());
  const pressed = useRef<HTMLElement | null>(null);

  const run = useCallback<Run>(async (key, start, failed = showError) => {
    if (started.current.has(key)) return undefined;
    started.current.add(key);
    const promise = start();
    pressed.current = document.activeElement as HTMLElement | null;
    setWorking(new Set(started.current));
    try {
      return await promise;
    } catch (error) {
      failed(error);
      return undefined;
    } finally {
      started.current.delete(key);
      setWorking(new Set(started.current));
    }
  }, []);

  // A button loses focus while it is disabled. Give it back, or start from the top if it is gone.
  useEffect(() => {
    const button = pressed.current;
    if (working.size || !button || button === document.body) return;
    pressed.current = null;
    const back = () => document.activeElement === document.body && button.isConnected && button.focus();
    back();
    // After a closing sheet, and after a list has moved the focus to its next row.
    const timer = setTimeout(() => {
      back();
      if (document.activeElement === document.body) document.getElementById("title")?.focus();
    }, 300);
    return () => clearTimeout(timer);
  }, [working]);

  return [useCallback((key: string) => working.has(key), [working]), run];
}
