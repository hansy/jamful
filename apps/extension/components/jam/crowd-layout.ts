/** Where the others stand around you: two front pairs (three in a big crowd), then rows behind. */
const WIDE = [-52, 52, -102, 102, -150, 150];
const NARROW = [-26, 26, -77, 77, -127, 127, -3];

export type Spot = { x: number; row: number };

export function spotsFor(count: number): Spot[] {
  const front = count > 8 ? 6 : 4;
  const row = (xs: number[], n: number) => xs.map((x) => ({ x, row: n }));
  return [...row(WIDE.slice(0, front), 0), ...row(NARROW, 1), ...row(WIDE, 2), ...row(NARROW, 3)];
}

/** Bigger when there are few, and never wider than the stage. */
export function crowdScale(count: number, width: number, widest: number): number {
  const wanted = count < 3 ? 1.8 : count < 9 ? 1.32 : 1;
  return width > 0 ? Math.min(wanted, (width / 2 - 4) / (widest + 19)) : wanted;
}

export const ROW_HEIGHT = 18;
