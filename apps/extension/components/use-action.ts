import { useCallback, useEffect, useRef, useState } from "react";
import { userFriendlyError } from "../lib/user-facing-errors";

/**
 * Pending/error state for one async action. `run` takes an already-created
 * promise so gesture-bound calls stay synchronous in the click handler.
 * Resolves with the result, or `undefined` on failure (never rejects).
 */
export function useAction() {
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);
  const run = useCallback(<T,>(promise: Promise<T>, fallback: string): Promise<T | undefined> => {
    setPending(true);
    setError(null);
    return promise.then(
      (value) => {
        if (mounted.current) setPending(false);
        return value;
      },
      (e: unknown) => {
        if (mounted.current) {
          setPending(false);
          setError(userFriendlyError(e, fallback));
        }
        return undefined;
      },
    );
  }, []);
  const clear = useCallback(() => setError(null), []);
  return { pending, error, run, clear };
}
