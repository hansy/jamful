import { memo } from "react";
import { CHARACTER_BOX, CHARACTER_LEGS, characterFor } from "@jamful/shared";

/** The little character for a person. `me` is you: always the same one, drawn in black. */
export const Character = memo(function Character({ seed, me }: { seed?: string; me?: boolean }) {
  const c = characterFor(me || seed === undefined ? null : seed);
  const eyes = c.eyeGap ? [20 - c.eyeGap, 20 + c.eyeGap] : [20];
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${CHARACTER_BOX.width} ${CHARACTER_BOX.height}`}
      className={`char${me ? " me" : c.tone ? " tone" : ""}`}
    >
      <path className="legs" d={CHARACTER_LEGS} />
      <path className="body" d={c.body} />
      <g className="eyes">
        <g style={{ "--b": `-${c.blinkDelay}s` } as React.CSSProperties}>
          {eyes.map((x) => (
            <ellipse key={x} className="eye" cx={x} cy={c.eyeY} rx={c.eyeGap ? 2.5 : 4.2} ry={c.eyeGap ? 3.3 : 4.2} />
          ))}
        </g>
      </g>
      <ellipse className="mouth" cx="20" cy={c.eyeY + 8} rx="2.6" ry="2.6" />
    </svg>
  );
});
