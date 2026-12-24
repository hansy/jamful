/** What a chat message or a reported quote may contain. */

/**
 * Removes controls and invisible characters (bidi overrides, zero-width, blank
 * fillers) and collapses whitespace. The joiner inside an emoji sequence stays.
 */
export function cleanText(raw: string): string {
  return raw
    .replace(/[\p{Cf}\u115F\u1160\u3164\uFFA0]/gu, (match, offset: number) =>
      match === "\u200D" &&
      /[\p{Extended_Pictographic}\p{Emoji_Modifier}\uFE0F]$/u.test(raw.slice(0, offset)) &&
      /^\p{Extended_Pictographic}/u.test(raw.slice(offset + 1))
        ? match
        : "",
    )
    .replace(/\s+/g, " ")
    .replace(/[\p{Cc}\p{Cs}]/gu, "")
    .replace(/ {2,}/g, " ")
    .trim();
}

/**
 * A scheme, `www.`, an IPv4 address, a name ending in a common domain suffix,
 * or any `name.tld/path`. Suffixes that are also chat words (`.so`, `.me`,
 * `.game`) only count with a path, so "gg.wp" and "nice.game" get through.
 */
const LINK_PATTERNS = [
  /https?:\/\//i,
  /(?<![a-z0-9])www\.[a-z0-9]/i,
  /(?<![\d.])(?:\d{1,3}\.){3}\d{1,3}(?![\d.])/,
  /[a-z0-9-]\.(?:com|net|org|edu|gov|gg|io|co|xyz|ly|tv|ru|cn|uk|de|fr|nl|br|jp)(?![a-z0-9-])/i,
  /[a-z0-9-]\.[a-z]{2,24}\/[^\s/]/i,
];

export function hasLink(text: string): boolean {
  // Fullwidth and ideographic dots read as dots.
  const plain = text.normalize("NFKC").replace(/\u3002/g, ".");
  return LINK_PATTERNS.some((pattern) => pattern.test(plain));
}
