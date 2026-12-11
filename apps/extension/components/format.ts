/** Small pure helpers shared by the popup and the games page. */

export function hashString(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) hash = (hash * 31 + value.charCodeAt(i)) | 0;
  return Math.abs(hash);
}

/** Stable palette slot (0-7) for a name, used for avatar and cover tints. */
export function slotFor(value: string): number {
  return hashString(value.toLowerCase()) % 8;
}

export function initialFor(value: string): string {
  const m = value.trim().match(/[\p{L}\p{N}]/u);
  return m ? m[0]!.toUpperCase() : "?";
}

export function hostOf(url: string): string {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}
