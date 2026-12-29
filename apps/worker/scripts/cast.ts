/** The people in the design's pictures (docs/design), shared by the seed and the bot. */
import covers from "../../../data/covers.json";
import rows from "../../../data/games.json";

export type Game = { url: string; name: string; cover?: string; down: boolean };
/** The first list of games (data/games.json), as migration 0009 has it. */
export const FIRST_GAMES: Game[] = rows.flatMap((row) => {
  const url = row.game_url.replace(/\/+$/, "");
  const cover = (covers as Record<string, { file: string }>)[url]?.file;
  // Some rows have a note where the address should be.
  return URL.canParse(url) ? [{ url, name: row.game_name, cover, down: String(row.is_up) === "0" }] : [];
});

/** The games in the pictures, by the start of their cover's file name. */
const PICTURED = {
  tiny: "c52b28adda54", deep: "0bcdba9ba420", critters: "a8bb124df1b2", up: "973014806462", kart: "080ba106e124",
  rave: "9699cb6fb36f", hamsters: "5bf59c4628cd", punch: "4cc21fc6aaaf", weave: "688184a078a3", ascent: "bb63618182db",
  spell: "5d51051f95dd", beast: "2b665b94394e", splash: "c408959a2b04", tempo: "b08967dc2e10", yar: "6b4b3479f49d",
  croaks: "9b5a4819003f", local: "b6cc46ed62b7", ronin: "24e81f3c4619", breach: "ee0e62204439", ride: "db7a1c78b387",
  kitty: "a300b5ae1cc6", relay: "ca6cd639f914", prompt: "b70250494c87", vibe: "10184476609a", stacked: "1b9744c3316d",
  skyfall: "65278f063a4f", strait: "5a3a206d496c", beatback: "9ef881161d23", heroes: "5b44c187a994",
  van: "40595e4040b7", chess: "14859c50885e", drone: "89478f1434a2", binary: "cf52a475e20e",
};

export type GameKey = keyof typeof PICTURED;

export function pictured(key: GameKey): Game {
  const game = FIRST_GAMES.find((entry) => entry.cover?.startsWith(PICTURED[key]));
  if (!game) throw new Error(`The first list has no game "${key}".`);
  return game;
}

export type CastMember = {
  name: string;
  /** An outfit and colour from the avatar studio, as drawn in the pictures. */
  outfit: string;
  color: number;
  /** To the tester. */
  is?: "friend" | "followed";
  /** Their friend code, to try adding them. */
  code?: string;
  playing?: GameKey;
  /** Newest first. */
  curated: GameKey[];
};

export const CAST: CastMember[] = [
  {
    name: "gus", outfit: "Knight", color: 6, is: "friend", playing: "spell",
    curated: ["spell", "tiny", "rave", "beast", "yar", "relay"],
  },
  {
    name: "priya-v", outfit: "Skater", color: 5, is: "friend", playing: "tiny",
    curated: ["breach", "kitty", "strait", "chess", "binary", "tiny", "up"],
  },
  {
    name: "sam", outfit: "Ranger", color: 3, is: "friend", playing: "critters",
    curated: ["tempo", "croaks", "breach", "vibe", "heroes", "binary", "critters", "spell"],
  },
  {
    name: "dottie", outfit: "Camper", color: 7, is: "friend",
    curated: ["croaks", "ride", "skyfall", "kart", "critters"],
  },
  { name: "wren", outfit: "Pilot", color: 9, is: "friend", curated: ["spell", "ascent"] },
  {
    name: "juno", outfit: "Barista", color: 2, is: "followed",
    curated: ["tempo", "croaks", "ronin", "prompt", "up", "tiny", "rave", "spell", "ascent", "splash", "weave", "kart"],
  },
  {
    name: "otto", outfit: "Builder", color: 4, is: "followed",
    curated: ["croaks", "local", "relay", "stacked", "beatback", "van", "drone", "punch", "hamsters", "beast"],
  },
  { name: "nell", outfit: "Gardener", color: 1, curated: [] },
  { name: "soupy", outfit: "DJ", color: 8, code: "PUPPY777", curated: [] },
];
