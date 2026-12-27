/** Joins class names. It does not settle clashes, so components take props for what varies. */
export function cn(...parts: (string | false | null | undefined)[]): string {
  return parts.filter(Boolean).join(" ");
}
