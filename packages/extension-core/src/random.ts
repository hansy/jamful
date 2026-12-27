/** Which of the games the server sent "Random game" goes to, alone. Decided on this device. */

/** How many recently shown games are kept out of the way. */
export const RANDOM_SEEN_MAX = 300;

/** Any game but the current one, and one not shown lately while there are such games left. */
export function pickRandom(
  urls: readonly string[],
  seen: readonly string[],
  current: string | null,
  random: () => number = Math.random,
): string | null {
  const skip = new Set(seen);
  const others = urls.filter((url) => url !== current);
  const fresh = others.filter((url) => !skip.has(url));
  const pool = fresh.length > 0 ? fresh : others;
  return pool[Math.floor(random() * pool.length)] ?? null;
}
