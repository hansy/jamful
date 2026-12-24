import type { Slot } from "./catalog";
type Choice = [string, string, string, string];
type Pair = [Choice, Choice];
const crest: Choice = ["Insignia", "North star", "Kingfisher", "Thorn rose"];
const badge: Choice = ["Badge", "Summit", "Lightning", "Comet"];
const fastener: Choice = ["Fastener", "Brass snaps", "Lacing", "Zipper"];
const pockets: Choice = ["Pocket cut", "Flaps", "Bellows", "Slash"];
const border: Choice = ["Embroidery", "Double piping", "Diamond braid", "Crisscross"];
const cut: Choice = ["Hem", "Swept", "Swallowtail", "Tattered"];
const clasp: Choice = ["Clasp", "Shield", "Moonstone", "Lucky knot"];
const collar: Choice = ["Neckline", "Stand collar", "Lapel", "Crossover"];
const trophy: Choice = ["Memento", "Compass", "Potion", "Lucky feather"];
const exhaust: Choice = ["Thrusters", "Bell", "Twin pipe", "Turbine"];
const cargo: Choice = ["Cargo", "Sleeping roll", "Map case", "Trail axe"];
const casing: Choice = ["Shell", "Riveted", "Vented", "Hazard stripes"];
const edge: Choice = ["Edge", "Piping", "Serrated", "Scalloped"];
const wrap: Choice = ["Binding", "Leather straps", "Chain", "Woven cord"];
const guard: Choice = ["Toe guard", "Steel", "Studs", "Fangs"];
const closure: Choice = ["Closure", "Cross laces", "Straps", "Buckles"];
const bootCuff: Choice = ["Ankle", "Foldover", "Fleece", "Spikes"];
const flashes: Choice = ["Side detail", "Speed lines", "Bolt", "Flying star"];
const crestToe: Choice = ["Toe detail", "Bow", "Heart", "Little horns"];
const style: Choice = ["Profile", "Rounded", "Faceted", "Fluted"];
const band: Choice = ["Trim", "Wrapped", "Studded", "Braided"];
const lace: Choice = ["Lacings", "Ribbons", "Chain", "Toggle"];
const spikes: Choice = ["Crown", "Spines", "Scales", "Crystals"];
const trinket: Choice = ["Charm", "Bell", "Bow", "Amethyst"];
export const clothingChoices: Partial<Record<Slot, Record<string, Pair>>> = {
  shirt: {
    Overalls: [["Bib", "Work pocket", "Cross braces", "Patched"], fastener],
    Plate: [["Forging", "Lamellar", "Sunburst", "Scale mail"], crest],
    Hoodie: [
      ["Front", "Kangaroo", "Zip front", "Lace up"],
      ["Drawstrings", "Cord", "Toggle", "Tassels"],
    ],
    Varsity: [["Team", "Hawks", "Tigers", "Sharks"], fastener],
    Robe: [["Runes", "Constellation", "Eclipse", "Arcane seals"], border],
    Suit: [collar, ["Tie", "Necktie", "Bow", "Cravat"]],
    Jersey: [
      ["Number", "1", "7", "11"],
      ["Kit", "Home stripes", "Away sash", "Checkers"],
    ],
    Apron: [pockets, ["Trade", "Chef", "Florist", "Smith"]],
    Puffer: [["Quilting", "Horizontal", "Diamond", "Vertical"], fastener],
    Poncho: [cut, border],
    Stripes: [["Pattern", "Breton", "Candy cane", "Referee"], badge],
    Jacket: [pockets, fastener],
    Tunic: [collar, border],
    "Racing suit": [["Livery", "Twin stripe", "Chequered", "Speed V"], badge],
    "Space suit": [
      ["Console", "Life support", "Oscilloscope", "Dials"],
      ["Harness", "Suspenders", "Utility", "Air hoses"],
    ],
    Flannel: [["Plaid", "Buffalo", "Tartan", "Windowpane"], fastener],
    Vest: [pockets, collar],
    Kimono: [
      ["Obi knot", "Butterfly", "Drum", "Ribbon"],
      ["Print", "Blossoms", "Waves", "Snow"],
    ],
    "Cable knit": [["Stitches", "Herringbone", "Cables", "Fair Isle"], collar],
    Tuxedo: [
      ["Tie", "Bow", "Bolo", "Ascot"],
      ["Boutonnière", "Rose", "Feather", "Star"],
    ],
    Chainmail: [["Mail", "Ring", "Scale", "Studded"], crest],
    Raincoat: [fastener, ["Safety tape", "Double bar", "Chevron", "Dotted"]],
    Corset: [
      ["Laces", "Straight", "Crossed", "Bowed"],
      ["Stays", "Whalebone", "Gold piping", "Rose vines"],
    ],
    Champion: [["Victory", "Laurels", "Wings", "Sunrays"], crest],
    Harness: [["Straps", "Crossed", "Sash", "Utility"], clasp],
    Bomber: [badge, pockets],
    Sailor: [
      ["Neckerchief", "Knot", "Long tails", "Bow"],
      ["Rank", "Cadet", "Captain", "Admiral"],
    ],
    Cardigan: [fastener, border],
    Tracksuit: [["Panel", "Racing lines", "Chevron", "Half zip"], badge],
    "Bone armor": [
      ["Bones", "Rib cage", "Crossbones", "Spine"],
      ["Relic", "Fang", "Skull", "Blood gem"],
    ],
  },
  wear: {
    Scarf: [
      ["Weave", "Ribbed", "Stripe", "Plaid"],
      ["Ends", "Fringe", "Forked", "Pompoms"],
    ],
    Cape: [cut, ["Heraldry", "Crowned sun", "Twin feathers", "Northern star"]],
    Satchel: [["Flap", "Envelope", "Twin buckle", "Saddle"], trophy],
    Jetpack: [exhaust, casing],
    Hood: [["Hood", "Fur lined", "Pointed", "Cat ears"], clasp],
    "Bow tie": [
      ["Style", "Butterfly", "Ribbon", "Batwing"],
      ["Pattern", "Plain", "Polka dots", "Pinstripe"],
    ],
    Chain: [["Links", "Cable", "Curb", "Pearls"], trinket],
    Medal: [
      ["Medallion", "Coin", "Star", "Shield"],
      ["Ribbon", "Tricolour", "Chevron", "Laurels"],
    ],
    Bandana: [
      ["Motif", "Outlaw", "Paisley", "Checker"],
      ["Knot", "Side tails", "Back bow", "Ring"],
    ],
    Ruff: [["Pleats", "Fan", "Lace", "Petals"], clasp],
    Collar: [["Cut", "Peter Pan", "Pointed", "Spiked"], trinket],
    Necktie: [
      ["Style", "Club", "Bolo", "Cravat"],
      ["Print", "Striped", "Dotted", "Harlequin"],
    ],
  },
  outer: {
    Mantle: [edge, crest],
    Cloak: [cut, clasp],
    Duster: [cut, ["Rear detail", "Storm flap", "Belt", "Cross straps"]],
    Wingsuit: [["Wing cut", "Falcon", "Bat", "Glider"], badge],
    "Fur stole": [["Pelt", "Ermine", "Lynx", "Tiger"], trinket],
  },
  back: {
    Pack: [cargo, trophy],
    "Angel wings": [
      ["Feathers", "Layered", "Flame", "Swan"],
      ["Tips", "Gilded", "Speckled", "Jewelled"],
    ],
    "Bat wings": [["Membrane", "Scallop", "Forked", "Torn"], spikes],
    Quiver: [["Fletching", "Feathers", "Barbs", "Bolts"], wrap],
    Rocket: [exhaust, ["Fins", "Delta", "Swept", "Forked"]],
    Shell: [["Carapace", "Hex tiles", "Concentric", "Spined"], edge],
    Propeller: [
      ["Rotor", "Twin blade", "Tri blade", "Vintage fan"],
      ["Hub", "Spinner", "Gear", "Gauge"],
    ],
    Tent: [["Roof", "A-frame", "Teepee", "Dome"], cargo],
    Banner: [cut, crest],
    Treasure: [
      ["Lock", "Keyhole", "Skull", "Gem"],
      ["Hoops", "Iron", "Cross straps", "Chain"],
    ],
    "Bow rig": [
      ["Bow", "Recurve", "Longbow", "Compound"],
      ["Ammo", "Single arrow", "Volley", "Fire arrows"],
    ],
    Bedroll: [wrap, trophy],
    "Jet fins": [["Fins", "Dart", "Split", "Sawtooth"], casing],
    Battery: [casing, ["Charge", "Cells", "Bolt", "Dial"]],
    Butterfly: [
      ["Wing cut", "Monarch", "Swallowtail", "Moth"],
      ["Pattern", "Eye spots", "Veins", "Moons"],
    ],
    Satellites: [
      ["Receiver", "Dish", "Orb", "Radar"],
      ["Aerial", "Beacons", "Fork", "Solar"],
    ],
    "Sword rack": [
      ["Blades", "Greatsword", "Crossed", "Katana"],
      ["Hilt", "Ring", "Winged", "Skull"],
    ],
    Tank: [casing, ["Plumbing", "Valve", "Hose", "Gauge"]],
    Parachute: [
      ["Canopy", "Dome", "Paraglider", "Scallop"],
      ["Panels", "Candy", "Star", "Rays"],
    ],
    Bookbag: [["School gear", "Books", "Ruler", "Brushes"], badge],
  },
  shoulders: {
    Pauldrons: [style, crest],
    Spikes: [spikes, band],
    Epaulettes: [["Fringe", "Tassels", "Chain", "Ribbon"], badge],
    Petals: [["Bloom", "Lotus", "Rose", "Iris"], trinket],
    Bolts: [["Fixture", "Hex", "Gear", "Piston"], casing],
  },
  waist: {
    Belt: [clasp, band],
    "Tool belt": [["Tools", "Hammer", "Wrench", "Vials"], clasp],
    Studs: [spikes, clasp],
    "Champion belt": [crest, ["Plate", "Oval", "Shield", "Wings"]],
    Pouches: [pockets, trophy],
  },
  wrists: {
    Cuffs: [style, band],
    Watch: [["Face", "Analog", "Digital", "Compass"], band],
    Wraps: [wrap, trinket],
    Bands: [["Armlet", "Bangle", "Stack", "Coil"], badge],
    Studs: [spikes, band],
  },
  gloves: {
    Mittens: [bootCuff, ["Knitting", "Ribs", "Snowflake", "Heart"]],
    Boxing: [["Padding", "Classic", "Quilt", "Knuckles"], badge],
    Claws: [["Talons", "Fangs", "Hooks", "Blades"], band],
    Grippers: [["Digits", "Pincers", "Articulated", "Magnet"], casing],
    Paws: [["Pads", "Kitten", "Bear", "Gecko"], bootCuff],
    Magic: [["Sigil", "Sun", "Eye", "Star"], trinket],
  },
  feet: {
    Leather: [closure, bootCuff],
    "High tops": [closure, flashes],
    Space: [guard, ["Ankle port", "Turbine", "Dial", "Bolts"]],
    Sneakers: [closure, flashes],
    Hiking: [closure, guard],
    Rain: [bootCuff, ["Print", "Drops", "Clouds", "Ducks"]],
    Skates: [["Chassis", "Rollers", "Inline", "Ice blade"], flashes],
    Sandals: [["Straps", "Gladiator", "Slides", "Crisscross"], trinket],
    Slippers: [["Mascot", "Bunny", "Cat", "Bear"], crestToe],
    Greaves: [style, guard],
    Winged: [["Wings", "Feathers", "Bat", "Flames"], closure],
    Cleats: [["Studs", "Metal", "Cones", "Blades"], flashes],
    Cowboy: [
      ["Spurs", "Star", "Wheel", "Fork"],
      ["Stitching", "Wheat", "Flame", "Horseshoe"],
    ],
    "Snow boots": [bootCuff, lace],
    "Ski boots": [["Ski tips", "Twin", "Shovel", "Split"], casing],
    Springs: [["Suspension", "Coil", "Piston", "Bellows"], flashes],
    Flippers: [["Fin", "Reef", "Split", "Webbed"], band],
    Platforms: [["Sole", "Wedge", "Block", "Tread"], closure],
    Clogs: [["Vents", "Dots", "Slits", "Star"], trinket],
    Paws: [["Claws", "Retracted", "Curved", "Crystal"], bootCuff],
  },
  tail: {
    Fox: [
      ["Brush", "Plume", "Twin", "Spiral"],
      ["Marking", "Tip", "Rings", "Flame"],
    ],
    Devil: [["Point", "Spade", "Trident", "Heart"], band],
    Dino: [spikes, ["Skin", "Stripes", "Scales", "Spots"]],
    Cable: [
      ["Plug", "Jack", "USB", "Clips"],
      ["Sleeve", "Coil", "Tape", "Nodes"],
    ],
    Cat: [["Curl", "Hook", "Loop", "Sway"], trinket],
    Ghost: [
      ["Spirit", "Flame", "Wisp", "Lantern"],
      ["Trail", "Veil", "Chain", "Cloud"],
    ],
  },
};
