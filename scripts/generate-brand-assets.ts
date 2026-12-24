/**
 * Icons, favicons, the social image and the store tiles, all from the same characters.
 * Run: bun run assets:brand
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { CHARACTER_LEGS, PRODUCT_METADATA, characterFor } from "../packages/shared/src/index";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const iconDir = join(root, "apps/extension/public/icon");
const storeDir = join(root, "apps/extension/store");
const websitePublic = join(root, "apps/website/public");

const you = characterFor(null);

/** The app icon. `live` adds the dot shown in the toolbar while others can see you on a game. */
function iconSvg(live = false): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="30" fill="#000"/><g transform="translate(64 66) scale(2.15) translate(-20 -26.5)"><path d="${CHARACTER_LEGS}" stroke="#fff" stroke-width="4.5" stroke-linecap="round"/><path d="${you.body}" fill="#fff" stroke="#fff" stroke-width="2" stroke-linejoin="round"/><circle cx="14.5" cy="23" r="3.1"/><circle cx="25.5" cy="23" r="3.1"/></g>${live ? '<circle cx="103" cy="25" r="25" fill="#fff"/><circle cx="103" cy="25" r="18" fill="#16a34a"/>' : ""}</svg>\n`;
}

/** One character standing with its feet at (x, y). */
function person(seed: string | null, x: number, y: number, scale: number): string {
  const c = characterFor(seed);
  const fill = seed === null ? "#111" : c.tone ? "#d6d6d6" : "#fff";
  const eye = seed === null ? "#fff" : "#111";
  const eyes = (c.eyeGap === 0 ? [0] : [-c.eyeGap, c.eyeGap])
    .map((dx) => `<ellipse cx="${20 + dx}" cy="${c.eyeY}" rx="2.6" ry="3.4" fill="${eye}"/>`)
    .join("");
  return `<g transform="translate(${x} ${y}) scale(${scale}) translate(-20 -46)"><path d="${CHARACTER_LEGS}" stroke="#111" stroke-width="2.6"/><path d="${c.body}" fill="${fill}" stroke="#111" stroke-width="2.4" stroke-linejoin="round"/>${eyes}</g>`;
}

const CROWD = ["mosswitch", "dottie", "pip", null, "juno", "okra", "tumbleweed", "fern"];

/** Headline over a line of characters. */
function bannerSvg(width: number, height: number, lines: string[], fontSize: number, count: number): string {
  const scale = height / 190;
  const ground = height * 0.86;
  const crowd = CROWD.slice(0, count);
  const step = Math.min((width * 0.86) / crowd.length, 62 * scale);
  const left = width / 2 - (step * (crowd.length - 1)) / 2;
  const text = lines
    .map(
      (line, i) =>
        `<text x="${width / 2}" y="${height * 0.2 + fontSize * (0.5 + i * 1.05)}" text-anchor="middle" font-family="Helvetica Neue, Helvetica, Arial, sans-serif" font-weight="700" font-size="${fontSize}" letter-spacing="${-fontSize * 0.035}" fill="#111">${line}</text>`,
    )
    .join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}"><rect width="100%" height="100%" fill="#fff"/>${text}<path d="M0 ${ground}H${width}" stroke="#111" stroke-width="${2.2 * scale}"/>${crowd.map((seed, i) => person(seed, left + step * i, ground, scale)).join("")}</svg>`;
}

const png = (svg: string, path: string, size?: number) => {
  const image = sharp(Buffer.from(svg), size ? { density: Math.max(72, (72 * size) / 128) * 2 } : {});
  return (size ? image.resize(size, size) : image).png().toFile(path);
};

async function main() {
  await Promise.all([iconDir, storeDir, websitePublic].map((dir) => mkdir(dir, { recursive: true })));
  const icon = iconSvg();
  await writeFile(join(iconDir, "jamful.svg"), icon, "utf-8");
  await writeFile(join(websitePublic, "favicon.svg"), icon, "utf-8");
  for (const size of [16, 24, 32, 48, 96, 128]) await png(icon, join(iconDir, `${size}.png`), size);
  for (const size of [16, 24, 32]) await png(iconSvg(true), join(iconDir, `live-${size}.png`), size);
  await png(icon, join(websitePublic, "favicon.png"), 128);
  await png(icon, join(websitePublic, "apple-touch-icon.png"), 180);

  const headline = ["Hop into tiny", "web games"];
  await png(bannerSvg(1200, 630, headline, 116, 8), join(websitePublic, "social-image.png"));
  await png(bannerSvg(440, 280, headline, 46, 5), join(storeDir, "promo-small.png"));
  await png(bannerSvg(1400, 560, ["Hop into tiny web games"], 104, 8), join(storeDir, "promo-marquee.png"));

  const listingPath = join(storeDir, "listing.json");
  const listing = JSON.parse(await readFile(listingPath, "utf-8")) as Record<string, unknown>;
  const { singlePurpose, permissions, privacy } = PRODUCT_METADATA.chromeStore;
  Object.assign(listing, {
    summary: PRODUCT_METADATA.chromeStoreSummary,
    single_purpose: singlePurpose,
    permissions_explanation: permissions,
    privacy_explanation: privacy,
  });
  await writeFile(listingPath, `${JSON.stringify(listing, null, 2)}\n`, "utf-8");
  console.log("Wrote brand assets.");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
