export const colors = [
  "#8661e9",
  "#fc5746",
  "#56cf98",
  "#ffb62e",
  "#5099ff",
  "#ff85b2",
  "#13bfcf",
  "#b3db39",
  "#fb8334",
  "#95705c",
  "#fff0ca",
  "#424156",
  "#281c28",
  "#68391e",
  "#d3b183",
  "#dadbe5",
];
export const swatches = [
  "Violet",
  "Red",
  "Mint",
  "Gold",
  "Blue",
  "Pink",
  "Aqua",
  "Lime",
  "Orange",
  "Brown",
  "Ivory",
  "Slate",
  "Ink",
  "Chestnut",
  "Sand",
  "Silver",
];

// Indexes are persisted. Append new styles without reordering existing entries.
const list = (names: string) => names.split("|");
const optional = (names: string) => ["None", ...list(names)];
const tools = list(
  "Free|Staff|Sword|Bow|Beacon|Coffee|Shield|Spellbook|Watering can|Lantern|Pickaxe|Blaster|Fishing rod|Shovel|Torch|Wrench|Hammer|Axe|Dagger|Saber|Trident|Microphone|Controller|Flag|Trophy|Balloon|Potion|Frying pan|Umbrella|Lollipop|Tennis racket|Skateboard|Lasso|Hook|Compass|Camera|Flashlight|Magnifier|Skull|Cane|Paintbrush|Key|Drumstick|Boomerang|Guitar|Snowboard|Kite|Pizza|Crystal ball|Hourglass|Sunflower|Map",
);
export const options = {
  body: list("Bean|Gem|Curve|Brick|Pebble|Capsule|Dewdrop|Bell|Pillow|Waist"),
  eyes: list(
    "Curious|Focused|Sleepy|Bright|Side eye|Happy|Starry|Pixel|Cat|Spiral|Button|Heart|Wink|Dreamy|Robot|Diamond",
  ),
  brows: optional("Bold|Arched|Worried|Raised|Notched"),
  hair: optional("Mullet|Curls|Bob|Mohawk|Twin buns|Ponytail|Spikes|Braids|Swoop|Locks"),
  beard: optional(
    "Stubble|Short|Bushy|Wizard|Braided|Forked|Goatee|Soul patch|Sideburns|Mutton chops|Mechanical|Spectral",
  ),
  mustache: optional("Handlebar|Chevron|Walrus|Curled|Pencil|Horseshoe|Imperial"),
  glasses: optional(
    "Round|Square|Monocle|Shades|Goggles|Visor|Heart frames|Half moon|Star shades|Eyepatch|Reading|Cyclops",
  ),
  face: optional("Bandage|Scar|Freckles|War paint|Blush|Stars|Whiskers|Respirator|Plaster|Bolt"),
  limbs: list("Classic|Spring|Robot|Gauntlet|Crystal|Vine"),
  gloves: list("Mittens|Boxing|Claws|Grippers|Paws|Magic"),
  ears: optional("Horns|Cat ears|Antennae|Long ears|Elf ears|Antlers|Fins"),
  tail: optional("Fox|Devil|Dino|Cable|Cat|Ghost"),
  head: list(
    "Bare|Wizard|Knight|Ranger|Pilot|Cap|Phones|Beanie|Orbit|Cowboy|Straw|Pirate|Crown|Top hat|Propeller|Racer|Samurai|Chef|Hard hat|Astronaut|Viking|Beret|Bandana|Bucket|Frog|Detective|Tiara|Hood|Goggles|Newspaper|Halo|Flower crown|Ushanka|Jester|Pumpkin|Mariner|Party cone|Flat cap|Mushroom|Fez|Spartan",
  ),
  pin: optional("Feather|Sprout|Flag|Beacon|Ribbon|Lightning|Flower|Satellite"),
  wear: optional("Scarf|Cape|Satchel|Jetpack|Hood|Bow tie|Chain|Medal|Bandana|Ruff|Collar|Necktie"),
  shirt: optional(
    "Overalls|Plate|Hoodie|Varsity|Robe|Suit|Jersey|Apron|Puffer|Poncho|Stripes|Jacket|Tunic|Racing suit|Space suit|Flannel|Vest|Kimono|Cable knit|Tuxedo|Chainmail|Raincoat|Corset|Champion|Harness|Bomber|Sailor|Cardigan|Tracksuit|Bone armor",
  ),
  outer: optional("Mantle|Cloak|Duster|Wingsuit|Fur stole"),
  back: optional(
    "Pack|Angel wings|Bat wings|Quiver|Rocket|Shell|Propeller|Tent|Banner|Treasure|Bow rig|Bedroll|Jet fins|Battery|Butterfly|Satellites|Sword rack|Tank|Parachute|Bookbag",
  ),
  shoulders: optional("Pauldrons|Spikes|Epaulettes|Petals|Bolts"),
  waist: optional("Belt|Tool belt|Studs|Champion belt|Pouches"),
  wrists: optional("Cuffs|Watch|Wraps|Bands|Studs"),
  hand: tools,
  offhand: tools,
  feet: list(
    "Leather|High tops|Space|Sneakers|Hiking|Rain|Skates|Sandals|Slippers|Greaves|Winged|Cleats|Cowboy|Snow boots|Ski boots|Springs|Flippers|Platforms|Clogs|Paws",
  ),
  move: list("Breathe|March|Hop|Sway|Float|Still|Stroll|Skip|Shuffle|Sneak|Strut|Skate|Teleport|Jet|Tumble"),
  idle: list(
    "Natural|Lookout|Foot tap|Read|Sip|Practice|Gaming|Petting|Doze|Meditate|Dance|Inspect|Juggle|Sit|Wave|Stretch",
  ),
};
export type Slot = keyof typeof options;
export const slots = Object.keys(options) as Slot[];
export const finishes = list("Velvet|Metal|Leather|Prism|Glass|Wood|Stone|Slime|Plush|Rubber");
export const traits = {
  width: 50,
  height: 50,
  taper: 50,
  lean: 50,
  armLength: 50,
  legLength: 50,
  thickness: 50,
  palmSize: 50,
  footSize: 50,
  eyeSize: 50,
  spacing: 50,
  energy: 55,
  curiosity: 78,
  bounce: 57,
  confidence: 65,
  coordination: 80,
  attitude: 65,
};
export type Trait = keyof typeof traits;
// Centred anatomical controls are independent of the equipped item sizes.
export const proportionRange = {
  width: 0.2,
  height: 0.19,
  taper: 0.28,
  thickness: 0.28,
  palmSize: 0.18,
  footSize: 0.15,
};
export function proportion(a: Avatar, key: keyof typeof proportionRange) {
  return 1 + ((a[key] - 50) * proportionRange[key]) / 50;
}
export const adjustable = slots.filter((k) => !["body", "eyes", "limbs", "move", "idle"].includes(k));
type Settings = Record<`${Slot}Color` | `${Slot}Size`, number>;
export type Avatar = Record<Slot, number> &
  typeof traits &
  Partial<Record<`choice_${Slot}_${number}_${number}`, number>> &
  Settings & {
    seed: number;
    finish: number;
    color: number;
    trim: number;
    hatTilt: number;
    curl: number;
    fullness: number;
    wingSpeed: number;
  };
export const isEmpty = (k: Slot, i: number) => i === 0 && ["Free", "None", "Bare"].includes(options[k][0]);
export const defaults: Record<string, number> = {
  hair: 13,
  beard: 13,
  mustache: 13,
  brows: 12,
  glasses: 11,
  gloves: 10,
  feet: 13,
  head: 0,
  hand: 3,
  offhand: 3,
};
const blank = Object.fromEntries(
  slots.flatMap((k) => [
    [k, 0],
    [k + "Color", defaults[k] ?? 4],
    [k + "Size", 50],
  ]),
) as Record<Slot, number> & Settings;
// Keep the original 0–100 calibration intact for saved characters.
export const eyeRange = { min: -100, max: 200 };
export function eyeScale(a: Pick<Avatar, "eyeSize">) {
  const n = a.eyeSize;
  return n < 0 ? 0.814 + 0.00114 * n : n > 100 ? 1.186 + 0.00114 * (n - 100) : 0.814 + 0.00372 * n;
}
export function eyeGap(a: Avatar) {
  const radius = 0.212 * eyeScale(a);
  const min = radius + 0.012;
  // Extend the original spacing slightly while keeping both eyes on the narrowest face.
  if (a.spacing < 0) return Math.max(0.196 + a.spacing * 0.0003, min);
  if (a.spacing > 100) return Math.max(0.296 + (a.spacing - 100) * 0.0005, min);
  return Math.max(0.196 + a.spacing * 0.001, min);
}

// The old slider had a dead zone once the eyes touched. Start the
// track at the first useful step without rewriting a stored preference.
export function spacingStart(a: Avatar) {
  const min = 0.212 * eyeScale(a) + 0.012;
  const step = min < 0.196 ? 0.0003 : 0.001;
  return Math.max(eyeRange.min, Math.floor((min - 0.196) / step));
}
export function normalize(raw: Partial<Avatar>): Avatar {
  const result: Avatar = {
    ...blank,
    ...traits,
    hatTilt: 50,
    curl: 50,
    fullness: 50,
    wingSpeed: 50,
    color: 0,
    trim: 3,
    seed: 1,
    finish: 0,
  };
  for (const k of Object.keys(result) as (keyof Avatar)[]) {
    const v = raw[k];
    if (!Number.isFinite(v)) continue;
    if (k === "eyeSize" || k === "spacing") {
      result[k] = Math.max(eyeRange.min, Math.min(eyeRange.max, Math.round(v!)));
      continue;
    }
    const max =
      k === "seed"
        ? 2147483647
        : k === "finish"
          ? finishes.length - 1
          : k === "color" || k === "trim" || k.endsWith("Color")
            ? colors.length - 1
            : k in options
              ? options[k as Slot].length - 1
              : 100;
    result[k] = Math.min(max, Math.max(0, Math.round(v!)));
  }
  for (const [key, v] of Object.entries(raw)) {
    const match = /^choice_([a-z]+)_(0|[1-9]\d?)_([01])$/.exec(key);
    if (!match || !Number.isFinite(v)) continue;
    const k = match[1] as Slot;
    if (adjustable.includes(k) && Number(match[2]) < options[k].length)
      result[key as keyof Avatar] = Math.min(2, Math.max(0, Math.round(v!)));
  }
  if (raw.offhand === undefined && raw.hand === 2) result.offhand = 6;
  for (const k of adjustable)
    if (raw[(k + "Color") as keyof Avatar] === undefined && defaults[k] === undefined)
      result[`${k}Color`] = result.trim;
  if (raw.headColor === undefined)
    result.headColor = result.head === 1 ? 0 : result.head === 3 ? 2 : result.trim;
  if (raw.hand === 2 && raw.handColor === undefined) result.handColor = 15;
  else if (raw.handColor === undefined) result.handColor = result.trim;
  if (raw.feetColor === undefined && result.feet !== 0) result.feetColor = result.trim;
  return result;
}
export function tint(a: Avatar, k: Slot) {
  return colors[a[`${k}Color`]];
}
export function size(a: Avatar, k: Slot) {
  return 0.72 + 0.0056 * a[`${k}Size`];
}
type Look = Partial<Avatar>;
export const genres: Record<string, string> = {};
export const outfits: Record<string, Avatar> = {};
function look(
  name: string,
  genre: string,
  body: number,
  color: number,
  trim: number,
  parts: Partial<Record<Slot, string>>,
  extra: Look = {},
) {
  const data: Look = { body, color, trim, move: 1 };
  for (const [k, label] of Object.entries(parts)) {
    const index = options[k as Slot].indexOf(label);
    if (index < 0) throw Error("Unknown " + k + " " + label);
    data[k as Slot] = index;
  }
  genres[name] = genre;
  outfits[name] = normalize({ ...data, ...extra });
}
look("Wizard", "Fantasy", 0, 0, 3, { head: "Wizard", wear: "Scarf", hand: "Staff" });
look("Knight", "Fantasy", 1, 1, 1, {
  eyes: "Focused",
  head: "Knight",
  hand: "Sword",
  offhand: "Shield",
  move: "Breathe",
});
look("Ranger", "Fantasy", 2, 2, 7, {
  eyes: "Side eye",
  head: "Ranger",
  wear: "Cape",
  hand: "Bow",
  feet: "Hiking",
});
look("Pilot", "Sci-fi", 3, 6, 4, {
  eyes: "Bright",
  head: "Pilot",
  wear: "Jetpack",
  hand: "Beacon",
  feet: "Space",
  move: "Float",
});
look("Scout", "Sci-fi", 5, 4, 5, { head: "Orbit", wear: "Jetpack", feet: "Space", move: "Sway" });
look("Skater", "Everyday", 4, 8, 0, {
  eyes: "Side eye",
  head: "Cap",
  wear: "Hood",
  feet: "High tops",
  move: "Hop",
  offhand: "Skateboard",
});
look("Barista", "Everyday", 0, 5, 6, {
  eyes: "Sleepy",
  head: "Beanie",
  wear: "Satchel",
  hand: "Coffee",
  feet: "Sneakers",
  move: "Breathe",
  mustache: "Handlebar",
});
look("DJ", "Rhythm", 1, 0, 7, {
  eyes: "Happy",
  head: "Phones",
  wear: "Hood",
  feet: "Sneakers",
  move: "Sway",
  idle: "Dance",
});
look("Rancher", "Western", 7, 8, 9, {
  head: "Cowboy",
  hair: "Mullet",
  mustache: "Imperial",
  hand: "Lasso",
  feet: "Cowboy",
  shirt: "Flannel",
  move: "Strut",
});
look("Gardener", "Cozy", 6, 2, 3, {
  head: "Straw",
  shirt: "Overalls",
  hand: "Watering can",
  feet: "Rain",
  move: "Stroll",
});
look("Captain", "Pirate", 3, 6, 1, {
  head: "Pirate",
  glasses: "Eyepatch",
  beard: "Braided",
  hand: "Hook",
  offhand: "Map",
  shirt: "Stripes",
});
look("Camper", "Survival", 0, 7, 8, {
  head: "Bucket",
  back: "Bedroll",
  hand: "Lantern",
  feet: "Hiking",
  beard: "Short",
});
look("Spook", "Horror", 9, 11, 0, { head: "Pumpkin", eyes: "Spiral", hand: "Skull", move: "Float" });
look("Jumper", "Platformer", 8, 1, 3, {
  head: "Propeller",
  feet: "Springs",
  gloves: "Boxing",
  move: "Skip",
});
look("Drifter", "Racing", 2, 3, 1, {
  head: "Racer",
  shirt: "Racing suit",
  hand: "Flag",
  move: "Skate",
});
look("Boxer", "Fighting", 1, 8, 1, {
  head: "Bandana",
  gloves: "Boxing",
  waist: "Champion belt",
  brows: "Bold",
  wrists: "Wraps",
});
look("Monarch", "Strategy", 5, 0, 3, {
  head: "Crown",
  beard: "Forked",
  outer: "Mantle",
  hand: "Cane",
  move: "Strut",
});
look("Delver", "Roguelike", 6, 11, 5, {
  head: "Hood",
  hand: "Dagger",
  offhand: "Potion",
  move: "Sneak",
});
look("Runner", "Cyberpunk", 8, 5, 6, {
  hair: "Mohawk",
  glasses: "Visor",
  limbs: "Robot",
  hand: "Saber",
  move: "Teleport",
});
look("Inventor", "Steampunk", 3, 9, 3, {
  head: "Top hat",
  glasses: "Goggles",
  mustache: "Curled",
  back: "Propeller",
  hand: "Wrench",
});
look("Builder", "Sandbox", 3, 4, 3, { head: "Hard hat", hand: "Pickaxe", waist: "Tool belt", shirt: "Vest" });
look("Sleuth", "Puzzle", 7, 9, 10, {
  head: "Detective",
  hand: "Magnifier",
  wear: "Bow tie",
  mustache: "Pencil",
});
look("Ace", "Sports", 4, 6, 10, {
  head: "Cap",
  shirt: "Jersey",
  hand: "Tennis racket",
  feet: "Cleats",
  move: "Skip",
});
look("High score", "Arcade", 8, 1, 3, {
  eyes: "Pixel",
  hand: "Controller",
  move: "Hop",
  idle: "Gaming",
});
const pick = (n: number) => Math.floor(Math.random() * n);
export function starter() {
  return {
    ...Object.values(outfits)[pick(Object.keys(outfits).length)],
    seed: pick(2147483647),
    energy: 30 + pick(65),
    bounce: 30 + pick(65),
    curiosity: 50 + pick(50),
    attitude: pick(100),
  };
}

export { variant, choiceKey } from "./variants";
export { details } from "./details";
export { avatarOf, emptyHanded, packAvatar, unpackAvatar } from "./pack";
