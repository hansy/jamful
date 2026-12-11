/** Game row synced to KV and returned to authenticated clients */
export const PRODUCT_METADATA = {
  name: "Jamful",
  shortName: "jamful",
  siteUrl: "https://jamful.social",
  description:
    "Save and organize the web games you play, and see what your friends are playing. Works on any web game, no account needed to start.",
  chromeStoreSummary:
    "Save the web games you play and see what friends are playing. Works on any web game. No account needed to start.",
  chromeStoreUrl:
    "https://chromewebstore.google.com/detail/jamful/inokkjgpmlfdlojccnpcopcdfoghgffa",
  repositoryUrl: "https://github.com/hansy/jamful",
  feedbackEmail: "feedback@jamful.social",
  socialImagePath: "/social-image.png",
  extensionPreviewPath: "/extension-preview.png",
  faviconPath: "/favicon.png",
  themeColor: "#09090b",
  chromeStore: {
    category: "Social & Communication",
    language: "en-US",
    singlePurpose:
      "Jamful keeps a personal library of the web games you like and, if you add friends, shows which of those games your friends are playing.",
    permissions:
      "activeTab reads the current page only when you click the Jamful button, so you can like it. Optional per-site access is requested only for the sites of games you like, to count play time, send the anonymous usage report and, if you share, show friends what you are playing. storage keeps your library and settings in your browser. alarms schedules presence updates and friend activity refreshes. identity opens the optional X sign-in window. Jamful does not request access to all sites, tabs, history or bookmarks.",
    privacy:
      "Your likes, covers, tags and exact play time stay in your browser. Once a day, Jamful sends one anonymous usage report for liked games (page address, play time range, session count; no account or identifier), which you can turn off in settings. An account is created only when you use friends features and stores a username, friendships, requests, blocks and invite codes; an optional keyed hash of your email (never the address) and optional X id, handle and avatar (no tokens). While you play a liked game with sharing on, its page origin, path and title are shared with mutual friends only.",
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

export * from "./social";
