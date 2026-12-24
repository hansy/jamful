/**
 * Which game "Next" goes to. Decided on this device, with no request.
 *
 * Purely random picks from hundreds of games would mean nobody ever meets. So
 * every browser derives the same short list from the clock, and Next goes
 * through that list first: people pressing Next around the same time keep
 * landing in the same few games. After that it is any game not seen lately.
 */

export const NEXT_WINDOW_MS = 30 * 60_000;
export const NEXT_SHARED_GAMES = 6;
/** How many recently shown games are kept out of the way. */
export const NEXT_SEEN_MAX = 300;

/** Small seeded generator (mulberry32): the same seed gives the same numbers everywhere. */
function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The games everyone's Next favours in this half hour. */
export function sharedGames(ids: readonly string[], now: number): string[] {
  const pool = [...ids].sort();
  const random = seeded(Math.floor(now / NEXT_WINDOW_MS));
  const out: string[] = [];
  while (out.length < NEXT_SHARED_GAMES && pool.length > 0) {
    out.push(pool.splice(Math.floor(random() * pool.length), 1)[0]!);
  }
  return out;
}

export function pickNext(
  ids: readonly string[],
  seen: readonly string[],
  current: string | null,
  now: number,
  random: () => number = Math.random,
): string | null {
  const skip = new Set(seen);
  const others = ids.filter((id) => id !== current);
  const fresh = (list: readonly string[]) => list.filter((id) => id !== current && !skip.has(id));
  for (const list of [fresh(sharedGames(ids, now)), fresh(others), others]) {
    if (list.length > 0) return list[Math.floor(random() * list.length)]!;
  }
  return null;
}
