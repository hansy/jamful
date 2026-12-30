/** Real games on opengame.io. Their clips and stills are cut from their own trailers, and are only shown once the creator says yes: see the README. */
export const LIST = [
  ["waffle-peak", "Waffle Peak", "@maxblade/waffle-peak", "Racing"],
  ["voxel-joust", "Voxel Joust", "@LightningK0ala/voxel-joust", "Sports"],
  ["lullwood", "Lullwood", "@ndragun/lullwood", "Platformer"],
  ["cats-vs-dogs", "Cats vs. Dogs", "@bloo/cats-vs-dogs", "Shooter"],
  ["farline", "Farline", "@ombrage/farline", "Racing"],
  ["hadal", "HADAL", "@Draggin/hadal", "Strategy"],
  ["wild-masquerade", "Wild Masquerade", "@tylerundefined/wild-masquerade", "Action"],
  ["longdrift", "Longdrift", "@mainichi/longdrift", "Racing"],
  ["tenfold", "Tenfold", "@teguh/tenfold", "RPG"],
  ["sunwise-geis", "Sunwise Geis", "@jhffmn/sunwise-geis", "Platformer"],
  ["friendly-fire-dept", "Friendly Fire Dept.", "@james/friendly-fire-dept", "Party"],
  ["seventh-wave", "SEVENTH WAVE", "@james/seventh-wave", "Sports"],
  ["snapshift-rc", "SNAPSHIFT RC", "@teyryn/snapshift-rc", "Racing"],
  ["clouds-of-oraya", "Clouds of Oraya", "@opus/clouds-of-oraya", "RPG"],
  ["snacktuary-has-fallen", "Snacktuary Has Fallen", "@barret/snacktuary-has-fallen", "RPG"],
  ["powder-keg-2", "Powder Keg", "@ghostjogger/powder-keg-2", "Sports"],
] as const;
export type GameId = (typeof LIST)[number][0];
export const FIRST = LIST[0];
/** The chapters. */
export type Step = "top" | "random" | "save" | "show" | "friends" | "squad" | "avatar";
