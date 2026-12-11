/**
 * Fetches a cover image for every game in data/games.json and writes it, shrunk,
 * to apps/website/public/covers/ so jamful.social serves it at /covers/<file>.
 *
 * Source per game, first that works:
 *   1. the game page's own share image (og:image, then twitter:image)
 *   2. the screenshot submitted with the game (Google Drive or a direct link)
 *
 * data/covers.json records which file belongs to which game URL;
 * scripts/build-registry.ts copies that into the bundled registry.
 *
 * Run: bun scripts/fetch-curated-covers.ts          (only games without a cover yet)
 *      bun scripts/fetch-curated-covers.ts --force  (every game again)
 */
import { createHash } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { pickMetaImage } from "../packages/extension-core/src/meta";

type SeedRow = { game_name: string; game_url: string; screenshot?: string; is_up?: number | string };
export type CoverSource = "page" | "screenshot";
export type CoversFile = Record<string, { file: string; source: CoverSource }>;

const root = fileURLToPath(new URL("..", import.meta.url));
const outDir = join(root, "apps/website/public/covers");
const manifestPath = join(root, "data/covers.json");

const WIDTH = 480;
const HEIGHT = 300;
const QUALITY = 72;
const CONCURRENCY = 10;
const TIMEOUT_MS = 12_000;
const MAX_HTML = 400_000;
const MAX_IMAGE_BYTES = 10_000_000;
/** Anything smaller is a favicon or a tracking pixel, not a cover. */
const MIN_WIDTH = 240;
const MIN_HEIGHT = 135;
const HEADERS = {
  "user-agent": "Mozilla/5.0 (compatible; link-preview-fetcher)",
  accept: "text/html,image/*;q=0.9,*/*;q=0.5",
};

const cleanUrl = (raw: string) => raw.replace(/\/+$/, "") || raw;
const fileFor = (url: string) => `${createHash("sha1").update(url).digest("hex").slice(0, 12)}.webp`;

async function get(url: string): Promise<Response | null> {
  try {
    const res = await fetch(url, { headers: HEADERS, redirect: "follow", signal: AbortSignal.timeout(TIMEOUT_MS) });
    return res.ok ? res : null;
  } catch {
    return null;
  }
}

/** Download an image and shrink it to the cover size. Null when it is not a usable picture. */
async function toCover(url: string): Promise<Buffer | null> {
  const res = await get(url);
  if (!res || !(res.headers.get("content-type") ?? "").startsWith("image/")) return null;
  try {
    const bytes = Buffer.from(await res.arrayBuffer());
    if (bytes.length === 0 || bytes.length > MAX_IMAGE_BYTES) return null;
    const image = sharp(bytes, { animated: false });
    const meta = await image.metadata();
    if ((meta.width ?? 0) < MIN_WIDTH || (meta.height ?? 0) < MIN_HEIGHT) return null;
    return await image
      .resize(WIDTH, HEIGHT, { fit: "cover", position: "attention" })
      .webp({ quality: QUALITY })
      .toBuffer();
  } catch {
    return null;
  }
}

async function shareImageOf(pageUrl: string): Promise<string | null> {
  const res = await get(pageUrl);
  if (!res || !(res.headers.get("content-type") ?? "").includes("html")) return null;
  try {
    return pickMetaImage((await res.text()).slice(0, MAX_HTML), res.url);
  } catch {
    return null;
  }
}

/** A direct image URL for a submitted screenshot link, or null. */
function screenshotUrl(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.hostname === "drive.google.com") {
      const id = url.searchParams.get("id") ?? url.pathname.match(/\/d\/([\w-]+)/)?.[1];
      return id ? `https://drive.google.com/thumbnail?id=${encodeURIComponent(id)}&sz=w960` : null;
    }
    return url.protocol === "https:" ? url.href : null;
  } catch {
    return null;
  }
}

async function coverFor(row: SeedRow): Promise<{ bytes: Buffer; source: CoverSource } | null> {
  const share = await shareImageOf(row.game_url);
  const fromPage = share ? await toCover(share) : null;
  if (fromPage) return { bytes: fromPage, source: "page" };
  const shot = screenshotUrl(row.screenshot);
  const fromShot = shot ? await toCover(shot) : null;
  return fromShot ? { bytes: fromShot, source: "screenshot" } : null;
}

async function main(): Promise<void> {
  const force = process.argv.includes("--force");
  const rows = JSON.parse(await readFile(join(root, "data/games.json"), "utf-8")) as SeedRow[];
  let manifest: CoversFile = {};
  try {
    manifest = JSON.parse(await readFile(manifestPath, "utf-8")) as CoversFile;
  } catch {
    /* first run */
  }
  await mkdir(outDir, { recursive: true });

  // One cover per game URL (a few URLs are listed more than once).
  const todo = [...new Map(rows.map((r) => [cleanUrl(r.game_url), r])).entries()].filter(
    ([url]) => force || !manifest[url],
  );
  const counts = { page: 0, screenshot: 0, none: 0 };
  let next = 0;
  let done = 0;

  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (next < todo.length) {
        const [url, row] = todo[next++]!;
        const cover = await coverFor(row);
        if (cover) {
          const file = fileFor(url);
          await writeFile(join(outDir, file), cover.bytes);
          manifest[url] = { file, source: cover.source };
          counts[cover.source] += 1;
        } else {
          delete manifest[url];
          counts.none += 1;
        }
        done += 1;
        if (done % 50 === 0) console.log(`${done}/${todo.length}`);
      }
    }),
  );

  const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)));
  await writeFile(manifestPath, `${JSON.stringify(sorted, null, 1)}\n`, "utf-8");
  console.log(
    `Tried ${todo.length}: ${counts.page} from the page, ${counts.screenshot} from the screenshot, ${counts.none} with none. ` +
      `${Object.keys(sorted).length} covers in ${manifestPath}`,
  );
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
