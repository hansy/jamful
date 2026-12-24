/**
 * The little character that stands for a person. The same seed (a username, or
 * an opaque id when signed out) always gives the same character, so nothing
 * about it is stored or sent. Drawn in a 40 x 48 box with its feet at the bottom.
 */

export const CHARACTER_BOX = { width: 40, height: 48 } as const;
export const CHARACTER_LEGS = "M15 40v6M25 40v6";

/** Body outline and the height its eyes sit at. */
const BODIES: readonly (readonly [path: string, eyeY: number])[] = [
  ["M4 40V22a16 16 0 0 1 32 0v18z", 22],
  ["M9 40V15a11 11 0 0 1 22 0v25z", 17],
  ["M5 40V17q0-5 5-5h20q5 0 5 5v23z", 23],
  ["M3 40 16 11q4-7 8 0l13 29z", 27],
  ["M6 40C-1 28 6 13 20 13s21 15 14 27z", 24],
  ["M5 40V11q0-5 5-3l10 6 10-6q5-2 5 3v29z", 23],
  ["M20 6c5 9 16 14 16 25 0 6-4 9-9 9H13c-5 0-9-3-9-9C4 20 15 15 20 6z", 28],
  ["M3 40v-9q0-6 7-6 0-13 10-13t10 13q7 0 7 6v9z", 22],
];

export type Character = {
  body: string;
  eyeY: number;
  /** Horizontal distance of each eye from the middle. 0 means a single eye. */
  eyeGap: number;
  /** A quarter-tone fill instead of white, for about a third of characters. */
  tone: boolean;
  /** Offset for the blink, in seconds, so a crowd does not blink together. */
  blinkDelay: number;
};

function hash(seed: string): number {
  let h = 7;
  for (let i = 0; i < seed.length; i += 1) h = (h * 31 + seed.charCodeAt(i)) >>> 0;
  return h;
}

/** `null` is you while signed out. */
export function characterFor(seed: string | null): Character {
  const h = seed === null ? 0 : hash(seed);
  const [body, eyeY] = BODIES[h % BODIES.length]!;
  return {
    body,
    eyeY,
    eyeGap: h % 11 === 3 ? 0 : 4 + ((h >> 4) % 3),
    tone: h % 3 === 1,
    blinkDelay: (h % 50) / 10,
  };
}
