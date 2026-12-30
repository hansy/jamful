import { LIST } from "./games";
const NAMES = LIST.map(([id]) => id as string);
/** The app only takes file names it would make itself. */
export const fileOf = (k: string) => `${String(NAMES.indexOf(k) + 1).padStart(12, "0")}.webp`;
export const srcOf = (f: string | null | undefined) => { const n = NAMES[parseInt(f ?? "0", 10) - 1]; return n ? `/clips/${n}.jpg` : ""; };
export const hostedCoverUrl = srcOf;
export const getCoverObjectUrl = async () => null;
export const forgetCoverObjectUrl = () => {};
