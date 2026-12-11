const SIZES = [16, 24, 32, 48] as const;

type RoundedBox = {
  x: number;
  y: number;
  w: number;
  h: number;
  r: number;
};

/**
 * How the button looks on one tab:
 * - `plain`: grey, everywhere else
 * - `liked`: amber, on a liked game you allowed while you are visible
 */
export type TabLook = "plain" | "liked";

const TILE: Record<TabLook, string> = { plain: "#9aa0a6", liked: "#f5a524" };
const INK: Record<TabLook, string> = { plain: "#24262a", liked: "#1a1205" };
const BADGE_BG = "#be123c";
const BADGE_TEXT = "#ffffff";

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function roundedRectPath(
  ctx: OffscreenCanvasRenderingContext2D,
  box: RoundedBox,
): void {
  const r = clamp(box.r, 0, Math.min(box.w / 2, box.h / 2));
  ctx.beginPath();
  ctx.moveTo(box.x + r, box.y);
  ctx.lineTo(box.x + box.w - r, box.y);
  ctx.quadraticCurveTo(box.x + box.w, box.y, box.x + box.w, box.y + r);
  ctx.lineTo(box.x + box.w, box.y + box.h - r);
  ctx.quadraticCurveTo(
    box.x + box.w,
    box.y + box.h,
    box.x + box.w - r,
    box.y + box.h,
  );
  ctx.lineTo(box.x + r, box.y + box.h);
  ctx.quadraticCurveTo(box.x, box.y + box.h, box.x, box.y + box.h - r);
  ctx.lineTo(box.x, box.y + r);
  ctx.quadraticCurveTo(box.x, box.y, box.x + r, box.y);
  ctx.closePath();
}

function fillRoundedRect(
  ctx: OffscreenCanvasRenderingContext2D,
  box: RoundedBox,
): void {
  roundedRectPath(ctx, box);
  ctx.fill();
}

/** Friends playing now, as badge text. Nothing at zero. */
function badgeText(count: number | null): string {
  if (count === null || count <= 0) return "";
  return count <= 9 ? String(count) : "9+";
}

/** Small dot in the top-right corner: there are incoming friend requests. */
function drawPendingDot(ctx: OffscreenCanvasRenderingContext2D, size: number): void {
  const r = Math.max(2.5, size * 0.17);
  const cx = size - r - size * 0.02;
  const cy = r + size * 0.02;
  ctx.save();
  ctx.beginPath();
  ctx.arc(cx, cy, r + Math.max(1, size * 0.05), 0, Math.PI * 2);
  ctx.fillStyle = "#ffffff";
  ctx.fill();
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.fillStyle = "#2563eb";
  ctx.fill();
  ctx.restore();
}

/** Same geometry as `public/icon/jamful.svg`, on a 64-unit grid. */
function drawIconImageData(size: number, look: TabLook, pending: boolean): ImageData {
  const canvas = new OffscreenCanvas(size, size);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    return new ImageData(size, size);
  }
  const u = size / 64;
  const tile = TILE[look];
  const ink = INK[look];

  ctx.fillStyle = tile;
  fillRoundedRect(ctx, { x: 0, y: 0, w: size, h: size, r: 16 * u });
  ctx.fillStyle = ink;
  fillRoundedRect(ctx, { x: 9 * u, y: 19 * u, w: 46 * u, h: 27 * u, r: 13.5 * u });
  ctx.fillStyle = tile;
  fillRoundedRect(ctx, { x: 17 * u, y: 30 * u, w: 13 * u, h: 5 * u, r: 1.5 * u });
  fillRoundedRect(ctx, { x: 21 * u, y: 26 * u, w: 5 * u, h: 13 * u, r: 1.5 * u });
  for (const [cx, cy] of [
    [40, 29.5],
    [46.5, 35.5],
  ] as const) {
    ctx.beginPath();
    ctx.arc(cx * u, cy * u, 3 * u, 0, Math.PI * 2);
    ctx.fill();
  }

  if (pending) {
    drawPendingDot(ctx, size);
  }

  return ctx.getImageData(0, 0, size, size);
}

export type ToolbarPresentation = {
  /** Friends playing now; null when there is no account (local-only mode). */
  onlineCount: number | null;
  /** Incoming friend requests (drawn as a dot). */
  pendingRequests: number;
};

type IconSet = Record<string, ImageData>;

/** One drawing per look, with and without the request dot. */
const drawn = new Map<string, IconSet>();

function iconSet(look: TabLook, pending: boolean): IconSet {
  const key = `${look}|${pending}`;
  let set = drawn.get(key);
  if (!set) {
    set = {};
    for (const size of SIZES) set[String(size)] = drawIconImageData(size, look, pending);
    drawn.set(key, set);
  }
  return set;
}

let lastRenderKey: string | null = null;
/** What each tab's button was last painted as. Lost with the worker, then simply repainted. */
const tabKeys = new Map<number, string>();

/**
 * Badge and the button every tab gets unless it shows a liked game. The hover
 * text is the extension's name, except on a tab that is being broadcast.
 */
export async function applyToolbarPresentation(p: ToolbarPresentation): Promise<void> {
  try {
    const pending = p.pendingRequests > 0;
    const renderKey = `${p.onlineCount === null ? "signed-out" : p.onlineCount}|${pending ? "pending" : "none"}`;

    if (lastRenderKey !== renderKey) {
      lastRenderKey = renderKey;
      await browser.action.setIcon({ imageData: iconSet("plain", pending) });
      // The count of friends playing rides on the browser's own badge.
      await browser.action.setBadgeBackgroundColor({ color: BADGE_BG });
      await browser.action.setBadgeTextColor?.({ color: BADGE_TEXT });
      await browser.action.setBadgeText({ text: badgeText(p.onlineCount) });
    }
  } catch {
    /* ignore */
  }
}

/**
 * Paint one tab's button and its hover text: "Playing <game>" while that tab
 * is broadcast, otherwise just the extension's name. Skipped when unchanged.
 */
export async function applyTabLook(
  tabId: number,
  look: TabLook,
  pending: boolean,
  playing: string | null,
): Promise<void> {
  const key = `${look}|${pending}|${playing ?? ""}`;
  if (tabKeys.get(tabId) === key) return;
  tabKeys.set(tabId, key);
  try {
    await browser.action.setIcon({ tabId, imageData: iconSet(look, pending) });
    await browser.action.setTitle({
      tabId,
      title: playing ? `Playing ${playing}` : browser.runtime.getManifest().name,
    });
  } catch {
    // The tab closed meanwhile.
    tabKeys.delete(tabId);
  }
}

/** The browser drops a tab's own button when it loads another page, so it must be painted again. */
export function forgetTabLook(tabId: number): void {
  tabKeys.delete(tabId);
}
