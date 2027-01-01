/** Where the European Union's rules on consent hold, or those of a neighbour with the same ones, outside Europe itself. */
const ELSEWHERE = new Set([
  "Africa/Ceuta",
  "America/Cayenne",
  "America/Guadeloupe",
  "America/Marigot",
  "America/Martinique",
  "Asia/Famagusta",
  "Asia/Nicosia",
  "Indian/Mayotte",
  "Indian/Reunion",
]);

/** By the computer's time zone, so that nobody has to be asked. In doubt, yes. */
export function mayBeInEurope(timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone): boolean {
  // Atlantic/ has Iceland, the Canaries, Madeira and the Azores.
  return ELSEWHERE.has(timeZone) || !/^(Africa|America|Asia|Australia|Indian|Pacific)\//.test(timeZone ?? "");
}
