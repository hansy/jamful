/** The toolbar button (background only). */
import { browser } from "wxt/browser";

const SIZES = [16, 24, 32] as const;
const paths = (prefix: string) => Object.fromEntries(SIZES.map((s) => [String(s), `/icon/${prefix}${s}.png`]));

let shown: string | null = null;

/** The button gets a dot, and says which game, while others can see you there. */
export async function showLive(title: string | null): Promise<void> {
  const key = title ?? "";
  if (shown === key) return;
  shown = key;
  try {
    await browser.action.setIcon({ path: paths(title ? "live-" : "") });
    await browser.action.setTitle({ title: title ? `On ${title}` : browser.runtime.getManifest().name });
  } catch {
    shown = null;
  }
}

/** Friend requests waiting for an answer, on the browser's own badge. */
export async function showRequests(count: number): Promise<void> {
  try {
    await browser.action.setBadgeBackgroundColor({ color: "#000000" });
    await browser.action.setBadgeTextColor?.({ color: "#ffffff" });
    await browser.action.setBadgeText({ text: count > 0 ? (count > 9 ? "9+" : String(count)) : "" });
  } catch {
    /* only decoration */
  }
}
