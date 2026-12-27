/** Telling friends which game you are on. Needs an account; never sent while Hidden. */

/** The extension renews this often while someone keeps playing. */
export const PRESENCE_RENEW_MS = 10 * 60_000;
/** Not renewed for this long means over (crashed or sleeping browser). */
export const PRESENCE_LEASE_MS = 12 * 60_000;

/** A random id for one visit to one game. Secret to the browser: it can end the visit. */
export const VISIT_ID_PATTERN = /^[A-Za-z0-9_-]{16,64}$/;

/** `POST /v2/presence` starts or renews a visit. Returns `OkResponse`. */
export type PresenceRequest = {
  /** Page URL of the game. The server keeps only origin + path. */
  url: string;
  sid: string;
  /** Used as the game's name. */
  title?: string;
};

/** `POST /v2/presence/stop` ends it. Returns `OkResponse`. */
export type PresenceStopRequest = { sid: string };
