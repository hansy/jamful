export const PRODUCT_METADATA = {
  name: "Jamful",
  shortName: "jamful",
  siteUrl: "https://jamful.social",
  description: "Play a random web game, save the ones you like, and play along with friends.",
  chromeStoreSummary: "Play random web games, keep the ones you like, and see what friends are playing. No account needed to start.",
  chromeStoreUrl:
    "https://chromewebstore.google.com/detail/jamful/inokkjgpmlfdlojccnpcopcdfoghgffa",
  repositoryUrl: "https://github.com/hansy/jamful",
  feedbackEmail: "feedback@jamful.social",
  socialImagePath: "/social-image.png",
  faviconPath: "/favicon.png",
  themeColor: "#0c0c0e",
  chromeStore: {
    category: "Social & Communication",
    language: "en-US",
    singlePurpose: "Jamful is for playing small web games: it opens a random one, keeps the ones you save, and lets you play along with friends.",
    permissions: "activeTab reads the current page only when you click the Jamful button, to know which game you are on. storage keeps your saved games and settings in your browser. alarms keeps what friends see and your squad up to date while the popup is closed. Jamful never asks for access to any site, or to your tabs, history or bookmarks.",
    privacy: "Without an account, your saved games stay in your browser. Signed up, they are stored on Jamful's server. Only you see them, except the ones you curate, which are public on your profile page with your username and avatar. Unless you choose Hidden, friends see when you play a game you curated, so its address and title are sent to Jamful then. A squad's members see its game and who is ready or away. An account stores a username, your email address or your Google, X or Bluesky id, your avatar, friend code, friends, follows, saved games and squad. If you agree when you first open it, Jamful collects anonymous usage stats: what you do in Jamful, and the addresses of games you save, remove or play. You can turn them off in Settings.",
  },
} as const;

export * from "./presence";
export * from "./social";
export * from "./squad";
