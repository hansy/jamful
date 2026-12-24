import { options, outfits, genres, starter, isEmpty, normalize, type Avatar, type Slot } from "./catalog";
export const genreNames = [...new Set(Object.values(genres))];
const themes: Record<string, string> = {
  Fantasy:
    "Spellbook|Staff|Crown|Knight|Sword|Shield|Bow|Ranger|Plate|Robe|Cape|Greaves|Angel wings|Potion|Wizard|Starry|Dragon|Crystal ball|Tiara|Sparkles|Quiver|Horns|Elf ears|Wingsuit|Orb|Winged|Trident|Tunic|Mantle|Chainmail|Bone armor|Magic|Stars|Braided",
  "Sci-fi":
    "Pilot|Satellite|Astronaut|Orbit|Scout|Jetpack|Beacon|Robot|Blaster|Saber|Space|Rocket|Space suit|Jet fins|Antennae|Battery|Tank|Drone|Mechanical|Planet|Grippers|Jet|Satellites|Cuffs|Visor|Mechanical|Float",
  Everyday:
    "Cap|Sneakers|Hoodie|High tops|Skateboard|Coffee|Watch|Satchel|Beanie|Jacket|Bob|Mullet|Goggles|Backpack|Bookbag|Cat|Ponytail|Scarf|Umbrella|Pizza|Curls|Round|Reading|Puffer|Hood|Bands|Glasses|Shades|Twin buns|Overalls|Beret|Camera|Varsity|Headphones|Raincoat|Cardigan|Suit|Belt|Bow tie|Necktie|Stubble|Bucket",
  Cozy: "Chicken|Mushroom|Overalls|Straw|Rain|Sunflower|Sprout|Leaf|Watering can|Fishing rod|Frying pan|Chef|Cable knit|Slippers|Coffee|Heart|Flower crown|Flower|Plush|Paws|Frog|Cat|Slime|Hearts|Petals|Apron|Twin buns|Bubbles|Sandals|Blush|Sleepy|Paintbrush|Fins",
  Survival:
    "Pack|Wrench|Tent|Quiver|Lantern|Torch|Axe|Shovel|Hiking|Dagger|Bow|Compass|Bedroll|Pouches|Bandage|Raincoat|Tank|Parachute|Flashlight|Snow boots|Ushanka|Cloak|Leaves|Camp|Antlers",
  Horror:
    "Skull|Ghost|Eyeball|Spectral|Bone armor|Pumpkin|Hood|Scar|Bat wings|Dagger|Spiral|Claws|Fins|Devil|Respirator|Cloak|Horns|Spikes",
  Platformer:
    "Skates|Propeller|Springs|Rocket|Jester|Jump|Hop|Skip|Star shades|Shell|Mushroom|Winged|Balloon|Coins|Lollipop|Key|Dino|Mini me",
  Racing:
    "Racer|Racing suit|Trophy|Flag|Goggles|Winged|Skates|Cleats|Harness|Shades|Steering|Sparks|Embers|Jet fins",
  Fighting:
    "Boxing|Bandana|Champion|Champion belt|Wraps|Spikes|Claws|Harness|War paint|Studs|Samurai|Kimono|Spartan|Gauntlet|Viking|Pauldrons|Mohawk|Bold|Belt|Headband|Fins",
  Strategy:
    "Crown|Mantle|Cane|Sword|Bookbag|Banner|Top hat|Monocle|Forked|Epaulettes|Tiara|Champion|Cloak|Pauldrons|Scepter|Hourglass",
  Roguelike:
    "Dagger|Potion|Hood|Lantern|Cloak|Runes|Key|Crystal|Chest|Eyepatch|Spellbook|Axe|Bow|Sword rack|Shadow|Duster|Knife|Bat wings|Horns|Skull|Torch|Sparks",
  Cyberpunk:
    "Visor|Saber|Mohawk|Robot|Grippers|Neon|Spikes|Cable|Mechanical|Blaster|Drone|Pilot|Harness|Bomber|Respirator|Headphones|Battery|Tactical|Jet fins|Studs|Teleport|Flashlight|Pixel|Pixels|Bolt",
  Western:
    "Cowboy|Lasso|Duster|Horse|Bandana|Leather|Flannel|Poncho|Mustache|Horseshoe|Imperial|Pouches|Mullet|Belt|Vest|Tumble|Cane",
  Pirate:
    "Pirate|Eyepatch|Hook|Treasure|Compass|Map|Trident|Mariner|Sailor|Braids|Braided|Handlebar|Satchel|Stripes|Belt|Sword|Chest|Banner|Spyglass",
  Steampunk:
    "Top hat|Goggles|Propeller|Wrench|Cane|Monocle|Curled|Mechanical|Clock|Tool belt|Watch|Puffer|Corset|Tank|Lantern|Hourglass|Fez|Spikes|Bow tie",
  Rhythm:
    "Phones|Microphone|Guitar|Drumstick|Dance|Star shades|Hood|Hoodie|Chain|Visor|Sparkles|Headphones|Platforms|Stars|Hearts|Mohawk|Skates|DJ",
  Sandbox:
    "Builder|Hard hat|Hammer|Pickaxe|Shovel|Pack|Tool belt|Wrench|Paintbrush|Vest|Goggles|Overalls|TNT|Clogs|Shirt|Pixel|Robot|Bookbag|Block",
  Puzzle:
    "Detective|Magnifier|Key|Spellbook|Monocle|Bow tie|Reading|Newspaper|Pencil|Hourglass|Origami|Top hat|Square|Cane|Flat cap|Map|Clock",
  Sports:
    "Cap|Jersey|Tennis racket|Trophy|Skateboard|Snowboard|Helmet|Tracksuit|Ski boots|Skates|Cleats|Medal|Sneakers|Football|Bands|Flag|Wraps|Varsity|Visor|Bow|Flippers|Parachute|Headband",
  Arcade:
    "Controller|Pixel|Pixels|Star shades|High tops|Joystick|Propeller|Coins|Saber|Retro|Phones|Robot|Gem|Balloon|Neon|Heart|Lollipop|Party cone|Lightning|Starry|Stars",
};
export function matches(slot: Slot, i: number, genre: string) {
  if (!genre) return true;
  if (isEmpty(slot, i)) return false;
  const label = options[slot][i];
  return (
    themes[genre]?.split("|").includes(label) ||
    Object.entries(outfits).some(([name, a]) => genres[name] === genre && a[slot] === i)
  );
}
export function combine(current: Avatar, next: Avatar, locks: Slot[]) {
  const result = { ...next };
  for (const k of locks) {
    for (const key of Object.keys(result) as (keyof Avatar)[])
      if (key.startsWith("choice_" + k + "_")) delete result[key];
    for (const key of Object.keys(current) as (keyof Avatar)[])
      if (key.startsWith("choice_" + k + "_")) result[key] = current[key]!;
    result[k] = current[k];
    result[`${k}Color`] = current[`${k}Color`];
    result[`${k}Size`] = current[`${k}Size`];
    if (k === "body")
      Object.assign(result, {
        width: current.width,
        height: current.height,
        taper: current.taper,
        lean: current.lean,
        finish: current.finish,
        color: current.color,
      });
    if (k === "head") result.hatTilt = current.hatTilt;
    if (k === "beard") result.fullness = current.fullness;
    if (k === "mustache") result.curl = current.curl;
    if (k === "back") result.wingSpeed = current.wingSpeed;
    if (k === "limbs")
      Object.assign(result, {
        armLength: current.armLength,
        legLength: current.legLength,
        thickness: current.thickness,
        palmSize: current.palmSize,
        footSize: current.footSize,
      });
    if (k === "eyes") Object.assign(result, { spacing: current.spacing, eyeSize: current.eyeSize });
  }
  return result;
}
export function shuffle(a: Avatar, genre: string, locked: Slot[]) {
  const pick = <T>(values: T[]) => values[Math.floor(Math.random() * values.length)];
  const theme = genre || pick(genreNames);
  const names = Object.keys(outfits).filter((name) => genres[name] === theme);
  const seed = starter();
  const next = {
    ...seed,
    ...outfits[pick(names)],
    seed: seed.seed,
    energy: seed.energy,
    curiosity: seed.curiosity,
    bounce: seed.bounce,
    attitude: seed.attitude,
  };
  next.body = Math.floor(Math.random() * options.body.length);
  next.eyes = Math.floor(Math.random() * options.eyes.length);
  next.color = Math.floor(Math.random() * 10);
  for (const k of ["head", "hand", "shirt", "feet", "hair", "mustache", "back"] as Slot[]) {
    const candidates = options[k].map((_, i) => i).filter((i) => matches(k, i, theme));
    if (candidates.length && (k === "head" || k === "hand" || Math.random() < 0.48))
      next[k] = pick(candidates);
  }
  return combine(a, normalize(next), locked);
}
