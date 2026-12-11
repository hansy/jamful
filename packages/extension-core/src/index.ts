/**
 * Pure, browser-independent logic for the Jamful extension.
 */
export * from "./url";
export * from "./likes";
export * from "./play";
export * from "./username";
export * from "./feed";
export * from "./usage";

export const HEARTBEAT_INTERVAL_MS = 60_000;
/** Self-presence older than this is considered stopped (matches the server session expiry). */
export const SESSION_EXPIRY_MS = 120_000;
export * from "./meta";
