import { characterClass, characterSvg } from "#/lib/character-svg";

/** A person. Size it with a class on the wrapper, e.g. `[&>svg]:w-7`. */
export function Character({ seed, className = "" }: { seed: string | null; className?: string }) {
  return (
    <span
      className={`inline-block ${characterClass(seed)} ${className}`}
      dangerouslySetInnerHTML={{ __html: characterSvg(seed) }}
    />
  );
}
