/** Reading a page's share image out of its HTML, without a DOM (works in a service worker). */

const META_TAG = /<meta\b[^>]*>/gi;
const ATTR = /([a-zA-Z_:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
/** Most specific first. */
const IMAGE_KEYS = ["og:image:secure_url", "og:image:url", "og:image", "twitter:image", "twitter:image:src"];

function decodeEntities(value: string): string {
  return value
    .replace(/&amp;/gi, "&")
    .replace(/&quot;/gi, '"')
    .replace(/&#0*39;|&apos;/gi, "'")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">");
}

/**
 * The page's share image (`og:image`, then `twitter:image`) as an absolute
 * https URL (http only for localhost, for local builds), or null when the page declares none.
 */
export function pickMetaImage(html: string, baseUrl: string): string | null {
  const found = new Map<string, string>();
  for (const tag of html.match(META_TAG) ?? []) {
    const attrs: Record<string, string> = {};
    for (const m of tag.matchAll(ATTR)) attrs[m[1]!.toLowerCase()] = m[2] ?? m[3] ?? m[4] ?? "";
    const key = (attrs.property ?? attrs.name ?? "").trim().toLowerCase();
    const content = attrs.content?.trim();
    if (key && content && !found.has(key)) found.set(key, decodeEntities(content));
  }
  for (const key of IMAGE_KEYS) {
    const value = found.get(key);
    if (!value) continue;
    try {
      const url = new URL(value, baseUrl);
      const local = url.hostname === "localhost" || url.hostname === "127.0.0.1";
      if (url.protocol === "https:" || (url.protocol === "http:" && local)) return url.href;
    } catch {
      /* not a URL; try the next key */
    }
  }
  return null;
}
