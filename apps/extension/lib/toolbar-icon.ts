/** The number on the toolbar button (background only). */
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
