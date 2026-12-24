/** Sample games, people and chat for the homepage demo. None of it is real activity. */
export const GAMES = (
  [
    ["UP! with a stranger", "upwithastranger.com", "973014806462", 5],
    ["Tiny Skies", "tinyskies.vercel.app", "c52b28adda54", 1],
    ["Deep Sea Duel", "deepseaduel.life", "0bcdba9ba420", 9],
    ["Sky Critters", "www.skycritters.io", "a8bb124df1b2", 3],
    ["SplashPop Arena", "splashpoparena.com", "c408959a2b04", 13],
    ["Stoke Slopes", "stokeslopes.com", "df7d742427df", 2],
    ["Tank Town", "tanktown.kristapsbezbailis.com", "cce8e5c1b6d1", 7],
    ["Bees vs Wasps", "beesvswasps.com", "6baa1814bc04", 1],
    ["Overthrow", "overthrow.gg", "245e645f883b", 11],
    ["Super Vibe Kart", "vibek.art", "080ba106e124", 6],
    ["Raveswords", "fight.neets.fun", "9699cb6fb36f", 4],
    ["FULL SEND", "fullsend.game", "c74658033af7", 8],
  ] as const
).map(([name, host, cover, people]) => ({ name, host, people, cover: `/covers/${cover}.webp` }));

export const NAMES =
  "mosswitch tinrobot juno_k oatmilk rexx dottie plum_ biscuit wren nokia3310 hal soupy mint.t gus koala_b pip orla zed fern_ tobi lumen crumb ada_q moth".split(
    " ",
  );

/** Game index to the friend who is on it. */
export const FRIENDS: Record<number, string> = { 3: "sam", 8: "priya_v" };

/** Messages already in each game's chat, one list per game. */
export const HISTORY: string[][] = [
  ["how do you get past the second bit", "hold jump, then let go late"],
  ["been here all morning lol"],
  ["this music though", "right??", "ok one more round"],
  ["the little hats"],
  ["who keeps knocking me off", "sorry", "not sorry"],
  ["found a shortcut on the left"],
  ["my tank is stuck in a tree"],
  ["just me and the bees"],
  ["gg", "again?"],
  ["banana on the last corner every time"],
  ["swords AND lasers"],
  ["i cannot stop"],
];

export const GREETINGS = ["hey", "oh hi", "yo", "welcome"];
export const REPLIES = ["haha yes", "same", "do it", "ok watch this", "wait really?"];
