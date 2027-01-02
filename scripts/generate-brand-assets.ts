/**
 * Icons (also the Safari app's), favicons, the social image and the store tiles: dark ground, amber controller tile.
 * The banners draw real avatars in headless Chromium (e2e's Playwright).
 * Run: bun run assets:brand
 */
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { chromium } from "../e2e/node_modules/@playwright/test";
import { PRODUCT_METADATA } from "../packages/shared/src/index";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const iconDir = join(root, "apps/extension/public/icon");
const storeDir = join(root, "apps/extension/store");
const websitePublic = join(root, "apps/website/public");
const safariApp = join(root, "apps/extension/safari/Jamful");

/** The one part of Bun used here; the repo does not install Bun's types. */
declare const Bun: {
  build(options: { entrypoints: string[]; target: "browser"; minify: boolean }): Promise<{
    success: boolean;
    logs: unknown[];
    outputs: { text(): Promise<string> }[];
  }>;
};

const AMBER = "#f5a524";
const AMBER_INK = "#1a1205";
const GROUND = "#0c0c0e";
const LINE = "Random web games, with friends";

// ---- The mark ----------------------------------------------------------------

type Mark = {
  grid: number;
  corner: number;
  /** x, y, width, height, corner. */
  pad: number[];
  cross: number[][];
  /** x, y, radius. Without a radius, a single pixel. */
  buttons: number[][];
};

/** The vector mark, the same shapes as `Logo` in the extension. */
const MARK: Mark = {
  grid: 64,
  corner: 16,
  pad: [9, 19, 46, 27, 13.5],
  cross: [[17, 30, 13, 5, 1.5], [21, 26, 5, 13, 1.5]],
  buttons: [[40, 29.5, 3], [46.5, 35.5, 3]],
};

/** Small sizes are redrawn on their own pixel grid, or the cross blurs away. */
const HINTED: Record<number, Mark> = {
  16: {
    grid: 16,
    corner: 4,
    pad: [2, 5, 12, 7, 3.5],
    cross: [[4, 8, 3, 1, 0], [5, 7, 1, 3, 0]],
    buttons: [[9, 7], [11, 9]],
  },
  24: {
    grid: 24,
    corner: 6,
    pad: [3, 7, 18, 10, 5],
    cross: [[6, 11, 6, 2, 0], [8, 9, 2, 6, 0]],
    buttons: [[15, 11, 1.25], [17.5, 13, 1.25]],
  },
  32: {
    grid: 32,
    corner: 8,
    pad: [4, 10, 24, 13, 6.5],
    cross: [[8, 15, 7, 3, 0.5], [10, 13, 3, 7, 0.5]],
    buttons: [[20, 15, 1.6], [23, 18, 1.6]],
  },
  48: {
    grid: 48,
    corner: 12,
    pad: [7, 14, 34, 21, 10.5],
    cross: [[13, 22, 10, 4, 1], [16, 19, 4, 10, 1]],
    buttons: [[30, 22, 2.25], [35, 27, 2.25]],
  },
};

const rect = ([x, y, w, h, r]: number[], fill: string) =>
  `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}"/>`;

type Colors = { tile: string; ink: string };
const BRAND: Colors = { tile: AMBER, ink: AMBER_INK };
/**
 * The toolbar button where friends can't see you playing. The ink is a dark brown, not a grey: Safari
 * paints an icon with no color in it in the Mac's accent color, so grey came out blue.
 */
const IDLE: Colors = { tile: "#9aa0a6", ink: "#33240a" };

function iconSvg(size: number, mark = HINTED[size] ?? MARK, corner = mark.corner, { tile, ink } = BRAND): string {
  const { grid, pad, cross, buttons } = mark;
  const dots = buttons.map(([x, y, r]) =>
    r ? `<circle cx="${x}" cy="${y}" r="${r}" fill="${tile}"/>` : rect([x!, y!, 1, 1, 0], tile),
  );
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${grid} ${grid}">${rect([0, 0, grid, grid, corner], tile)}${rect(pad, ink)}${cross.map((c) => rect(c, tile)).join("")}${dots.join("")}</svg>\n`;
}

const png = (svg: string, path: string) => sharp(Buffer.from(svg)).png().toFile(path);

async function writeIcons() {
  const vector = iconSvg(64, MARK);
  await writeFile(join(iconDir, "jamful.svg"), vector);
  await writeFile(join(websitePublic, "favicon.svg"), vector);
  for (const size of [16, 24, 32, 48, 96, 128]) await png(iconSvg(size), join(iconDir, `${size}.png`));
  for (const size of [16, 24, 32]) await png(iconSvg(size, undefined, undefined, IDLE), join(iconDir, `idle-${size}.png`));
  await png(iconSvg(128), join(websitePublic, "favicon.png"));
  // iOS rounds the corners itself and paints transparency black.
  await png(iconSvg(180, MARK, 0), join(websitePublic, "apple-touch-icon.png"));
}

/** The Mac app around the Safari extension. Apple's grid: a tile of 824 in a square of 1024. */
async function writeMacIcons() {
  const draw = async (size: number, path: string) => {
    const tile = Math.round((size * 824) / 1024);
    const before = Math.floor((size - tile) / 2);
    const after = size - tile - before;
    await sharp(Buffer.from(iconSvg(tile, MARK, 14.4)))
      .extend({ top: before, bottom: after, left: before, right: after, background: "#0000" })
      .png()
      .toFile(path);
  };
  const icons = join(safariApp, "Assets.xcassets/AppIcon.appiconset");
  for (const size of [16, 32, 128, 256, 512]) {
    for (const scale of [1, 2]) await draw(size * scale, join(icons, `mac-icon-${size}@${scale}x.png`));
  }
  await draw(256, join(safariApp, "Resources/Icon.png"));
}

// ---- The banners -------------------------------------------------------------

/** Outfit and colour from the avatar studio. */
const WALKERS: [string, number][] = [
  ["Ranger", 3], ["Skater", 5], ["Knight", 6], ["Camper", 7], ["Pilot", 9], ["Barista", 2],
];

/** Runs in the page: draws each walker, side on and mid-step, into its own canvas. */
const walkersSource = () => `
import { normalize, outfits } from ${JSON.stringify(join(root, "packages/avatar/src/catalog.ts"))};
import { renderer, rig } from ${JSON.stringify(join(root, "packages/avatar/src/engine.ts"))};

window.walk = (walkers) => {
  const gl = renderer(true);
  document.querySelectorAll("canvas").forEach((canvas, i) => {
    const [outfit, color] = walkers[i];
    const model = rig(normalize({ ...outfits[outfit], color, seed: 7, energy: 55, bounce: 45, move: 1, idle: 0 }), true);
    model.resume(i * 0.31);
    model.update(0, 0.75, true);
    const big = canvas.width * 2;
    gl.draw(model.world, big, big, 0.86, -0.2);
    const context = canvas.getContext("2d");
    context.imageSmoothingQuality = "high";
    context.drawImage(gl.canvas, 0, gl.canvas.height - big, big, big, 0, 0, canvas.width, canvas.height);
    model.dispose();
  });
  gl.dispose();
};
`;

async function bundleWalkers(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "jamful-brand-"));
  try {
    const entry = join(dir, "walkers.ts");
    await writeFile(entry, walkersSource());
    const built = await Bun.build({ entrypoints: [entry], target: "browser", minify: true });
    if (!built.success) throw new AggregateError(built.logs, "Could not bundle the avatars.");
    return await built.outputs[0]!.text();
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
}

async function font(family: string, file: string): Promise<string> {
  // The website already depends on both fonts.
  const require = createRequire(join(root, "apps/website/package.json"));
  const data = await readFile(require.resolve(`@fontsource-variable/${file}/files/${file}-latin-wght-normal.woff2`));
  return `@font-face{font-family:"${family}";font-weight:100 900;src:url(data:font/woff2;base64,${data.toString("base64")})}`;
}

type Banner = {
  path: string;
  width: number;
  height: number;
  logo: number;
  name: number;
  line: number;
  /** Size of one walker's square, how many, and the space under the ground. */
  art: number;
  count: number;
  floor: number;
};

const BANNERS: Banner[] = [
  { path: join(websitePublic, "social-image.png"), width: 1200, height: 630, logo: 104, name: 104, line: 40, art: 240, count: 6, floor: 44 },
  { path: join(storeDir, "promo-small.png"), width: 440, height: 280, logo: 48, name: 48, line: 21, art: 104, count: 5, floor: 18 },
  { path: join(storeDir, "promo-marquee.png"), width: 1400, height: 560, logo: 100, name: 100, line: 38, art: 220, count: 6, floor: 32 },
];

function bannerHtml(b: Banner, fonts: string): string {
  const unit = b.art / 88;
  const row = Array.from(
    { length: b.count },
    () => `<canvas width="${b.art}" height="${b.art}"></canvas>`,
  ).join("");
  return `<!doctype html><meta charset="utf-8"><style>${fonts}
body{margin:0;width:${b.width}px;height:${b.height}px;position:relative;overflow:hidden;background:${GROUND};color:#f4f4f5;font-family:Inter}
header{position:absolute;left:0;right:0;top:0;height:${b.height - b.art - b.floor}px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:${b.line * 0.5}px}
h1{margin:0;display:flex;align-items:center;gap:${b.logo * 0.28}px;font:700 ${b.name}px/1 "Space Grotesk";letter-spacing:-0.02em}
h1 svg{display:block}
p{margin:0;font-size:${b.line}px;line-height:1.2;color:#d4d4d8}
.row{position:absolute;left:0;right:0;bottom:${b.floor}px;display:flex;justify-content:center}
canvas{margin:0 ${-b.art * 0.09}px ${-9 * unit}px}
.ground{position:absolute;left:0;right:0;bottom:${b.floor}px;height:${3 * unit}px;background:repeating-linear-gradient(90deg,#71717a 0 ${16 * unit}px,transparent ${16 * unit}px ${24 * unit}px)}
</style>
<header><h1>${iconSvg(b.logo, MARK)}${PRODUCT_METADATA.name}</h1><p>${LINE}</p></header>
<div class="row">${row}</div><div class="ground"></div>`;
}

async function writeBanners() {
  const script = await bundleWalkers();
  const fonts = (await font("Space Grotesk", "space-grotesk")) + (await font("Inter", "inter"));
  const browser = await chromium.launch();
  try {
    for (const banner of BANNERS) {
      const page = await browser.newPage({ viewport: { width: banner.width, height: banner.height } });
      await page.setContent(bannerHtml(banner, fonts));
      await page.addScriptTag({ content: script, type: "module" });
      await page.waitForFunction("window.walk");
      await page.evaluate((walkers: typeof WALKERS) => (window as any).walk(walkers), WALKERS.slice(0, banner.count));
      await page.evaluate(() => document.fonts.ready.then(() => undefined));
      await page.screenshot({ path: banner.path });
      await page.close();
    }
  } finally {
    await browser.close();
  }
}

// ---- The store listing -------------------------------------------------------

async function writeListing() {
  const path = join(storeDir, "listing.json");
  const listing = JSON.parse(await readFile(path, "utf-8")) as Record<string, unknown>;
  const { singlePurpose, permissions, privacy } = PRODUCT_METADATA.chromeStore;
  Object.assign(listing, {
    summary: PRODUCT_METADATA.chromeStoreSummary,
    single_purpose: singlePurpose,
    permissions_explanation: permissions,
    privacy_explanation: privacy,
  });
  await writeFile(path, `${JSON.stringify(listing, null, 2)}\n`);
}

async function main() {
  await Promise.all([iconDir, storeDir, websitePublic].map((dir) => mkdir(dir, { recursive: true })));
  await writeIcons();
  await writeMacIcons();
  await writeBanners();
  await writeListing();
  console.log("Wrote brand assets.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
