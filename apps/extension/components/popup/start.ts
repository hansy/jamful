import { claimOAuth, takePopupStart } from "../../lib/client";
import { accountStore, avatarStore, emailFlowStore, friendsStore, likesStore, settingsStore, squadStore } from "../../lib/stores";
import { hasSignedUp } from "../../lib/state";
import { userFriendlyError } from "../../lib/user-facing-errors";
import type { Screen } from "./app";

export type Start = {
  path: Screen[];
  /** What went wrong with a sign-in that ended in the tab under the popup. */
  error: string | null;
  /** Their Jamful account was made just now. */
  created: boolean;
};

/** Which screen to open on. Finishes a sign-in first, and reads everything kept in this browser. */
export async function findStart(): Promise<Start> {
  const before = await accountStore.load();
  let error: string | null = null;
  const claimed = await claimOAuth().catch((e: unknown) => {
    error = userFriendlyError(e, "That sign-in didn't work. Try again.");
    return null;
  });
  const [asked, account, flow] = await Promise.all([
    takePopupStart().catch(() => null),
    accountStore.load(),
    emailFlowStore.load(),
    likesStore.load(),
    friendsStore.load(),
    squadStore.load(),
    avatarStore.load(),
    settingsStore.load(),
  ]);
  const ended = typeof asked === "object" && !claimed ? asked : null;
  if (ended && "signInError" in ended) error ??= ended.signInError;
  const created = claimed?.created ?? (ended != null && "created" in ended);
  // It was to add a way of signing in, which is in Settings.
  if (hasSignedUp(before)) {
    const next: Screen[] = claimed || error ? ["settings"] : asked === "friends" ? ["friends"] : [];
    return { path: ["home", ...(created ? [] : next)], error, created };
  }
  if (claimed || hasSignedUp(account)) return { path: ["home"], error: null, created };
  return { path: error || flow ? ["home", "sign-up"] : asked === "friends" ? ["home", "friends"] : ["home"], error, created: false };
}
