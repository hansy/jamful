import { CHARACTER_BOX, CHARACTER_LEGS, characterFor } from "@jamful/shared";

/** `null` is you: always drawn in black. */
export function characterClass(seed: string | null): string {
  if (seed === null) return "me";
  return characterFor(seed).tone ? "tone" : "";
}

/** The character as SVG markup. Styled by `.char` in styles.css. */
export function characterSvg(seed: string | null): string {
  const c = characterFor(seed);
  const y = c.eyeY;
  const eye = (x: number) => `<ellipse class="eye" cx="${x}" cy="${y}" rx="2.5" ry="3.3"/>`;
  const eyes = c.eyeGap
    ? eye(20 - c.eyeGap) + eye(20 + c.eyeGap)
    : `<circle class="eye" cx="20" cy="${y}" r="4.2"/>`;
  return (
    `<svg class="char" viewBox="0 0 ${CHARACTER_BOX.width} ${CHARACTER_BOX.height}" aria-hidden="true">` +
    `<path class="legs" d="${CHARACTER_LEGS}"/><path class="body" d="${c.body}"/>` +
    `<g class="eyes"><g style="--b:-${c.blinkDelay}s">${eyes}</g></g>` +
    `<ellipse class="mouth" cx="20" cy="${y + 8}" rx="2.6" ry="2.6"/></svg>`
  );
}
