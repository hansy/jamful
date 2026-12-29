/** The avatar being edited. It stays on this page until Save. */
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { packAvatar, unpackAvatar, type Avatar } from "@jamful/avatar";
import { toast, toastFailure } from "../../components/ui";
import { setAvatar } from "../../lib/client";
import { avatarStore } from "../../lib/stores";

export const still = (avatar: Avatar): Avatar => ({ ...avatar, move: 0, idle: 0 });

export function useSavedAvatar(initial: Avatar) {
  const [avatar, change] = useState(initial);
  const stored = unpackAvatar(useSyncExternalStore(avatarStore.subscribe, avatarStore.getSnapshot));
  const saved = packAvatar(stored ? still(stored) : initial);
  const packed = packAvatar(avatar);
  const pending = packed !== saved;
  /** Kept on this browser, but the account does not have it. The background tries again too. */
  const [unsent, setUnsent] = useState(false);

  // Another studio tab, or signing in, may change it. That shows here, unless there are changes to keep.
  const before = useRef(saved);
  useEffect(() => {
    if (before.current === saved) return;
    if (packed === before.current) change(still(unpackAvatar(saved)!));
    before.current = saved;
  }, [saved, packed]);

  // Closing the tab, reloading or going elsewhere: the browser asks, in its own words.
  useEffect(() => {
    if (!pending) return;
    const ask = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = true;
    };
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [pending]);

  const saving = useRef(false);
  const save = async (): Promise<void> => {
    if (saving.current) return;
    saving.current = true;
    try {
      await setAvatar(packed);
      setUnsent(false);
      toast("Avatar saved.");
    } catch {
      setUnsent(true);
      toastFailure("Couldn't save.", { label: "Try again", run: () => void save() });
    } finally {
      saving.current = false;
    }
  };

  return { avatar, change, save, canSave: pending || unsent };
}
