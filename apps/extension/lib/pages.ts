/** The extension's own full pages. Works from the background and from other pages. */
import { browser } from "wxt/browser";

/** Being opened. A tab says which page it is on only once that has loaded, and a second click may come sooner. */
const opening = new Set<string>();

/** Open one, or go to the tab it is already in. `part` becomes its hash; an open page gets a `hashchange`. */
export async function openExtensionPage(page: "library.html" | "avatar.html" | "popup.html", part?: string): Promise<void> {
  const base = browser.runtime.getURL(`/${page}` as never);
  const url = part ? `${base}#${part}` : base;
  const [there] = await browser.tabs.query({ url: base }).catch(() => []);
  if (there?.id == null) {
    if (opening.has(page)) return;
    opening.add(page);
    setTimeout(() => opening.delete(page), 1000);
    await browser.tabs.create({ url, active: true });
    return;
  }
  await browser.tabs.update(there.id, { active: true, ...(part && there.url !== url ? { url } : {}) });
  // It reads which screen to open on as it loads.
  if (page === "popup.html") await browser.tabs.reload(there.id);
  await browser.windows?.update(there.windowId, { focused: true }).catch(() => undefined);
}
