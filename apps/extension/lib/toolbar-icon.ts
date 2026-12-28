/** The toolbar button (background only). Grey unless a tab is told otherwise. */
import { browser } from "wxt/browser";
import type { SquadState } from "@jamful/shared";

/** An invite to a squad; else, in one with someone, how many are ready. */
function badgeText({ squad, invite }: SquadState): string {
  if (invite) return "1";
  if (!squad || squad.members.length < 2) return "";
  const ready = squad.members.filter((m) => m.ready).length;
  return ready > 0 ? String(ready) : "";
}

export async function showBadge(state: SquadState): Promise<void> {
  try {
    await browser.action.setBadgeBackgroundColor({ color: "#0c0c0e" });
    await browser.action.setBadgeTextColor?.({ color: "#ffffff" });
    await browser.action.setBadgeText({ text: badgeText(state) });
  } catch {
    /* only decoration */
  }
}

const SIZES = [16, 24, 32];
const paths = (prefix: string) => Object.fromEntries(SIZES.map((size) => [String(size), `/icon/${prefix}${size}.png`]));

/** Amber on a tab where friends can see you playing `game`, grey for null. Rejects when the tab is gone. */
export async function showPlaying(tabId: number, game: string | null): Promise<void> {
  await browser.action.setIcon({ tabId, path: paths(game ? "" : "idle-") });
  await browser.action.setTitle({ tabId, title: game ? `Playing ${game}` : browser.runtime.getManifest().name });
}
