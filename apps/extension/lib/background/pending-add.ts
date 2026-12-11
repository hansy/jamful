/**
 * All-or-nothing adds. The popup asks the browser for a game's site permission
 * and Chrome may close the popup while that prompt is open, so the page to add
 * is parked here first. When the permission arrives the background adds it; if
 * it never does, nothing is saved.
 */
import { browser } from "wxt/browser";
import type { LikeTabResult, TabSnapshot } from "../messages";
import { hasHostPermission } from "../permissions";
import { likeTab } from "./likes";

const KEY = "pendingAdd";
/** A prompt left unanswered longer than this no longer adds anything. */
const PENDING_MS = 2 * 60_000;

type PendingAdd = { tab: TabSnapshot; at: number };

let memory: PendingAdd | null = null;

async function read(): Promise<PendingAdd | null> {
  try {
    const stored = (await browser.storage.session.get(KEY))[KEY] as PendingAdd | undefined;
    return stored ?? memory;
  } catch {
    return memory;
  }
}

async function write(value: PendingAdd | null): Promise<void> {
  memory = value;
  try {
    if (value) await browser.storage.session.set({ [KEY]: value });
    else await browser.storage.session.remove(KEY);
  } catch {
    /* in-memory copy is enough for the life of this worker */
  }
}

export async function setPendingAdd(tab: TabSnapshot): Promise<void> {
  await write({ tab, at: Date.now() });
}

export async function clearPendingAdd(): Promise<void> {
  await write(null);
}

/** Called when a permission was granted: add the parked page if it is the one just allowed. */
export async function addPendingIfAllowed(): Promise<LikeTabResult | null> {
  const pending = await read();
  if (!pending) return null;
  if (Date.now() - pending.at > PENDING_MS) {
    await write(null);
    return null;
  }
  if (!(await hasHostPermission(pending.tab.url))) return null;
  await write(null);
  try {
    return await likeTab(pending.tab);
  } catch {
    return null;
  }
}
