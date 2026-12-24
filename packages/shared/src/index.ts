/** Game row synced to KV and returned to authenticated clients */
export const PRODUCT_METADATA = {
  name: "Jamful",
  shortName: "jamful",
  siteUrl: "https://jamful.social",
  description: "Press Next to hop to another small web game, and see who else is there.",
  chromeStoreSummary: "Press Next to hop to another small web game, and see who else is there. No account needed.",
  chromeStoreUrl:
    "https://chromewebstore.google.com/detail/jamful/inokkjgpmlfdlojccnpcopcdfoghgffa",
  repositoryUrl: "https://github.com/hansy/jamful",
  feedbackEmail: "feedback@jamful.social",
  socialImagePath: "/social-image.png",
  faviconPath: "/favicon.png",
  themeColor: "#ffffff",
  chromeStore: {
    category: "Social & Communication",
    language: "en-US",
    singlePurpose: "Jamful takes you from one small web game to the next and shows who else is on the same game, with a chat.",
    permissions: "activeTab reads the current page only when you click the Jamful button, to know which game you are on. storage keeps your liked games and settings in your browser. alarms ends and renews your visit to a game. sidePanel lets you keep Jamful open beside a game. Optional access to a single site is asked for only when you like a game while signed in, so friends can see you playing there. Jamful asks for no site access when installed, and never for all sites, tabs, history or bookmarks.",
    privacy: "Liked games, muted people and exact play time stay in your browser. While you are on a game, its address and a random id for that visit are sent to Jamful so you can be counted there; signed in, people on that game see your username. The Hidden setting stops this. Chat messages can be read by anyone on that game and are deleted within 24 hours. Friends see your game only if you liked it and share it. An account stores a username, a keyed hash of your email (never the address), friendships, requests and reports. Once a day, Jamful sends one anonymous usage report for liked games, which you can turn off.",
  },
} as const;

export type Game = {
  id: string;
  name: string;
  url: string;
  icon_url: string;
};

/* ---- Legacy v1 shapes, still returned by the worker's v1 stubs (apps/worker/src/routes/v1.ts) ---- */

export type FriendPreview = {
  name: string;
  avatar_url: string;
};

export type GamePreview = {
  name: string;
  url: string;
  icon_url: string;
};

export type FeedEntry = {
  friend: FriendPreview;
  game: GamePreview;
  session_id: string;
};

export type GraphSyncStatus =
  | "never"
  | "queued"
  | "running"
  | "succeeded"
  | "failed";

export type GraphSyncTrigger = "initial" | "manual";

export type GraphSyncRunSummary = {
  id: string;
  trigger: GraphSyncTrigger;
  status: GraphSyncStatus;
  requested_at: number;
  started_at: number | null;
  finished_at: number | null;
  jamful_edges_found: number | null;
  error_message: string | null;
};

export type GraphStatusResponse = {
  status: GraphSyncStatus;
  last_synced_at: number | null;
  error_message: string | null;
  active_run: GraphSyncRunSummary | null;
  last_run: GraphSyncRunSummary | null;
};

export * from "./character";
export * from "./room";
export * from "./social";
