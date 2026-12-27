/** The avatar being edited: every change kept at once, sent when changes settle, and undone step by step. */
import { useCallback, useEffect, useRef, useState } from "react";
import { packAvatar, unpackAvatar, type Avatar } from "@jamful/avatar";
import { keepAvatar, setAvatar } from "../../lib/client";
import { avatarStore } from "../../lib/stores";

const SETTLE_MS = 800;

export const still = (avatar: Avatar): Avatar => ({ ...avatar, move: 0, idle: 0 });

export function useSavedAvatar(initial: Avatar) {
  const [avatar, show] = useState(initial);
  const [past, setPast] = useState<Avatar[]>([]);
  const [failed, setFailed] = useState(false);
  const current = useRef(initial);
  const sliding = useRef(false);
  /** A change not yet sent. */
  const pending = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  /** Only the answer to the latest send counts. */
  const sends = useRef(0);
  const writing = useRef(0);

  const write = useCallback((request: Promise<null>) => {
    writing.current++;
    return request.finally(() => writing.current--);
  }, []);

  const send = useCallback(() => {
    window.clearTimeout(timer.current);
    pending.current = false;
    const mine = ++sends.current;
    void write(setAvatar(packAvatar(current.current))).then(
      () => mine === sends.current && setFailed(false),
      () => mine === sends.current && setFailed(true),
    );
  }, [write]);

  const keep = useCallback(() => {
    // The popup reads this copy, so it does not wait for the changes to settle.
    void write(keepAvatar(packAvatar(current.current))).catch(() => undefined);
  }, [write]);

  const apply = useCallback(
    (next: Avatar) => {
      current.current = next;
      show(next);
      pending.current = true;
      window.clearTimeout(timer.current);
      timer.current = window.setTimeout(send, SETTLE_MS);
    },
    [send],
  );

  const changes = (next: Avatar) => packAvatar(next) !== packAvatar(current.current);
  const remember = () => {
    const before = current.current;
    setPast((all) => [...all, before]);
  };

  const change = (next: Avatar) => {
    sliding.current = false;
    if (!changes(next)) return;
    remember();
    apply(next);
    keep();
  };
  /** One step of a drag or a held key: the whole of it is one step to undo. */
  const slide = (next: Avatar) => {
    if (!changes(next)) return;
    if (!sliding.current) remember();
    sliding.current = true;
    apply(next);
  };
  const endSlide = () => {
    if (!sliding.current) return;
    sliding.current = false;
    keep();
  };
  const undo = () => {
    const previous = past.at(-1);
    if (!previous) return false;
    sliding.current = false;
    setPast(past.slice(0, -1));
    apply(previous);
    keep();
    return true;
  };

  useEffect(() => {
    const leave = () => pending.current && send();
    /** Another studio tab, or signing in, may have changed it: the last change wins. */
    const look = () => {
      if (document.visibilityState !== "visible") return leave();
      if (pending.current || writing.current) return;
      const saved = unpackAvatar(avatarStore.getSnapshot());
      if (!saved || packAvatar(still(saved)) === packAvatar(current.current)) return;
      current.current = still(saved);
      show(current.current);
      setFailed(false);
    };
    window.addEventListener("pagehide", leave);
    window.addEventListener("focus", look);
    document.addEventListener("visibilitychange", look);
    return () => {
      window.removeEventListener("pagehide", leave);
      window.removeEventListener("focus", look);
      document.removeEventListener("visibilitychange", look);
    };
  }, [send]);

  return { avatar, change, slide, endSlide, undo, canUndo: past.length > 0, failed, retry: send };
}
