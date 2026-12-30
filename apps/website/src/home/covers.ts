/** Pictures of the games, also in place of the extension's `lib/covers`. */
import CLIPS from "virtual:clips";
import { LIST, type GameId } from "./games";

const NAMES = LIST.map(([id]) => id as string);
export const hasClip = (id: GameId) => CLIPS.includes(id);
const color = (n: number) => `hsl(${(n * 67 + 215) % 360} 48% 44%)`;
/** Behind a game: a frame of it, or a plain color. */
export const ground = (id: GameId) => (hasClip(id) ? `center / cover url("/clips/${id}.jpg")` : color(NAMES.indexOf(id)));
/** Its cover: a frame of it, or its first letter. */
export const still = (id: GameId) => {
  if (hasClip(id)) return `/clips/${id}.jpg`;
  const n = NAMES.indexOf(id);
  return `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 160 100"><rect width="160" height="100" fill="${color(n)}"/><text x="80" y="69" text-anchor="middle" font-family="ui-rounded,system-ui,sans-serif" font-weight="800" font-size="54" fill="#fff" fill-opacity=".9">${LIST[n]![1][0]}</text></svg>`)}`;
};

/** The app only takes file names it would make itself. */
export const fileOf = (id: string) => `${String(NAMES.indexOf(id) + 1).padStart(12, "0")}.webp`;
export const srcOf = (file: string | null | undefined) => { const id = NAMES[parseInt(file ?? "0", 10) - 1]; return id ? still(id as GameId) : ""; };
export const hostedCoverUrl = srcOf;
export const getCoverObjectUrl = async () => null;
export const forgetCoverObjectUrl = () => {};
