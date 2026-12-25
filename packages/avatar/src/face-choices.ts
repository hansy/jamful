import type { Choice, Choices } from "./variants";
type Pair = [Choice, Choice];
const clasp: Choice = ["Fastening", "Gold cuff", "Silk bow", "Crystal"];
const ornaments: Choice = ["Adornment", "Natural", "Gold rings", "Wildflowers"];
const tips: Choice = ["Finish", "Brushed", "Split tips", "Frosted"];
const fringe: Choice = ["Fringe", "Swept", "Center part", "Choppy"];
const cuts: Choice = ["Cut", "Straight", "Wavy", "Jagged"];
const bridge: Choice = ["Bridge", "Single", "Double", "Keyhole"];
const trim: Choice = ["Corners", "Plain", "Wings", "Stars"];
const mood: Choice = ["Expression", "Relaxed", "Skeptical", "Determined"];
const ends: Choice = ["Ends", "Tapered", "Forked", "Blunt"];
const placement: Choice = ["Placement", "Left", "Right", "Both"];
const pair: Choice = ["Placement", "Both", "Left", "Right"];
const style: Choice = ["Pattern", "Solid", "Split", "Triple"];
const accent: Choice = ["Detail", "Clean", "Studs", "Stitches"];
const choiceMap = (keys: string[], a: Choice, b: Choice) =>
  Object.fromEntries(keys.map((name): [string, Pair] => [name, [a, b]]));
export const faceChoices: Choices = {
  hair: {
    Mullet: [fringe, ["Back", "Feathered", "Wild", "Two-tone"]],
    Curls: [fringe, ["Ringlets", "Tight", "Loose", "Streaked"]],
    Bob: [fringe, ["Ends", "Blunt", "Flipped", "Dipped"]],
    Mohawk: [
      ["Crest", "Fan", "Split", "Spiked"],
      ["Dye", "Solid", "Fire", "Ice"],
    ],
    "Twin buns": [["Buns", "Coiled", "Braided", "Knotted"], clasp],
    Ponytail: [["Tie", "High", "Low", "Side"], clasp],
    Spikes: [
      ["Direction", "Fanned", "Swept", "Jagged"],
      ["Dye", "Solid", "Fire", "Ice"],
    ],
    Braids: [["Plaits", "Twin", "Single", "Four"], clasp],
    Swoop: [fringe, ornaments],
    Locks: [["Locks", "Loose", "Tied", "Braided"], ornaments],
  },
  beard: {
    Stubble: [
      ["Coverage", "Full", "Chin", "Jawline"],
      ["Grain", "Straight", "Slanted", "Crossed"],
    ],
    Short: [cuts, ornaments],
    Bushy: [["Volume", "Cloud", "Split", "Windblown"], ornaments],
    Wizard: [["Flow", "Pointed", "Windswept", "Twisted"], ornaments],
    Braided: [["Plaits", "Single", "Twin", "Triple"], clasp],
    Forked: [["Branches", "Twin", "Trident", "Fan"], tips],
    Goatee: [["Shape", "Spear", "Spade", "Twist"], clasp],
    "Soul patch": [["Shape", "Teardrop", "Diamond", "Fork"], tips],
    Sideburns: [["Cut", "Tapered", "Boxed", "Swept"], ornaments],
    "Mutton chops": [["Side locks", "Flared", "Curled", "Split"], ornaments],
    Mechanical: [
      ["Construction", "Pistons", "Cables", "Blades"],
      ["Terminals", "Brass", "Sensors", "Spikes"],
    ],
    Spectral: [
      ["Flow", "Flames", "Windswept", "Crescent"],
      ["Tips", "Wisp", "Ice", "Stars"],
    ],
  },
  mustache: {
    ...choiceMap(["Chevron", "Walrus", "Pencil", "Horseshoe"], ["Grooming", "Classic", "Parted", "Swept"], ends),
    ...choiceMap(["Handlebar", "Curled", "Imperial"], ["Curl", "Classic", "Loop", "Swoosh"], tips),
  },
  brows: choiceMap(["Bold", "Arched", "Worried", "Raised", "Notched"], mood, ends),
  glasses: {
    ...choiceMap(
      ["Round", "Square", "Shades", "Goggles", "Heart frames", "Half moon", "Star shades", "Reading"],
      bridge,
      trim,
    ),
    Monocle: [
      ["Side", "Left", "Right", "Pair"],
      ["Mount", "Chain", "Rivets", "Gear"],
    ],
    Eyepatch: [
      ["Eye", "Left", "Right", "Crossed"],
      ["Emblem", "Plain", "Cross", "Star"],
    ],
    ...choiceMap(
      ["Visor", "Cyclops"],
      ["Display", "Beam", "Bars", "Scanner"],
      ["Casing", "Smooth", "Bolted", "Finned"],
    ),
  },
  face: {
    ...choiceMap(["Bandage", "Scar", "Plaster"], placement, accent),
    ...choiceMap(["War paint", "Whiskers", "Bolt"], pair, style),
    Freckles: [pair, ["Pattern", "Scatter", "Cluster", "Constellation"]],
    Blush: [pair, ["Shape", "Oval", "Stripes", "Heart"]],
    Stars: [pair, ["Shape", "Star", "Sparkle", "Cluster"]],
    Respirator: [
      ["Filter", "Twin", "Central", "Grille"],
      ["Housing", "Smooth", "Bolted", "Fanged"],
    ],
  },
};
