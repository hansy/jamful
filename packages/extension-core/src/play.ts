/**
 * Local play-time accumulation.
 *
 * The background keeps one PlayState. Every time it re-evaluates the focused
 * tab (tab/window events and a 60 s alarm) it calls `transitionPlay` with the
 * like currently matched (or null) and applies the returned credits to the
 * like records. All functions are pure so they can be tested without a browser.
 */
import type { LikeRecord } from "./likes";

/** How often the background re-checks while a game is being played. */
export const PLAY_TICK_MS = 60_000;
/**
 * Largest gap between two checkpoints that is still credited as play time.
 * A larger gap means the browser or computer was asleep or closed; the old
 * session is then closed at its last checkpoint and nothing is credited for the gap.
 */
export const MAX_CHECKPOINT_GAP_MS = 3 * 60_000;
/** Returning to the same game within this window continues the same play session. */
export const SESSION_RESUME_MS = 5 * 60_000;

export type PlaySession = {
  likeId: string;
  startedAt: number;
  lastCheckpointAt: number;
};

export type EndedPlay = {
  likeId: string;
  endedAt: number;
};

export type PlayState = {
  current: PlaySession | null;
  lastEnded: EndedPlay | null;
};

export type PlayCredit = {
  likeId: string;
  /** Milliseconds of play to add to `totalPlayMs`. */
  creditMs: number;
  /** True when a new session started (bumps `playCount`). */
  newSession: boolean;
  at: number;
};

export function emptyPlayState(): PlayState {
  return { current: null, lastEnded: null };
}

export function coercePlayState(raw: unknown): PlayState {
  if (!raw || typeof raw !== "object") return emptyPlayState();
  const v = raw as Record<string, unknown>;
  const cur = v.current as Record<string, unknown> | null | undefined;
  const ended = v.lastEnded as Record<string, unknown> | null | undefined;
  const num = (x: unknown): x is number => typeof x === "number" && Number.isFinite(x);
  return {
    current:
      cur && typeof cur.likeId === "string" && num(cur.startedAt) && num(cur.lastCheckpointAt)
        ? { likeId: cur.likeId, startedAt: cur.startedAt, lastCheckpointAt: cur.lastCheckpointAt }
        : null,
    lastEnded:
      ended && typeof ended.likeId === "string" && num(ended.endedAt)
        ? { likeId: ended.likeId, endedAt: ended.endedAt }
        : null,
  };
}

/**
 * Advance the play state to `now`, given the like that is currently being
 * played (`matchedLikeId`, or null when no tracked game is focused).
 */
export function transitionPlay(
  state: PlayState,
  matchedLikeId: string | null,
  now: number,
  opts: { maxGapMs?: number; resumeMs?: number } = {},
): { state: PlayState; credits: PlayCredit[] } {
  const maxGap = opts.maxGapMs ?? MAX_CHECKPOINT_GAP_MS;
  const resumeMs = opts.resumeMs ?? SESSION_RESUME_MS;
  const credits: PlayCredit[] = [];
  let current = state.current;
  let lastEnded = state.lastEnded;

  if (current) {
    const gap = now - current.lastCheckpointAt;
    if (gap < 0) {
      // Clock went backwards: re-anchor without crediting.
      current = { ...current, lastCheckpointAt: now };
    } else if (gap > maxGap) {
      // Asleep or closed: close the old session at its last checkpoint.
      lastEnded = { likeId: current.likeId, endedAt: current.lastCheckpointAt };
      current = null;
    } else {
      if (gap > 0) credits.push({ likeId: current.likeId, creditMs: gap, newSession: false, at: now });
      current = { ...current, lastCheckpointAt: now };
      if (current.likeId !== matchedLikeId) {
        lastEnded = { likeId: current.likeId, endedAt: now };
        current = null;
      }
    }
  }

  if (!current && matchedLikeId) {
    const resumed =
      lastEnded != null && lastEnded.likeId === matchedLikeId && now - lastEnded.endedAt <= resumeMs;
    current = { likeId: matchedLikeId, startedAt: now, lastCheckpointAt: now };
    credits.push({ likeId: matchedLikeId, creditMs: 0, newSession: !resumed, at: now });
  }

  return { state: { current, lastEnded }, credits };
}

/** Apply one credit to a like record. */
export function applyPlayCredit<T extends Pick<LikeRecord, "totalPlayMs" | "playCount" | "lastPlayedAt">>(
  record: T,
  credit: Pick<PlayCredit, "creditMs" | "newSession" | "at">,
): T {
  return {
    ...record,
    totalPlayMs: record.totalPlayMs + Math.max(0, credit.creditMs),
    playCount: record.playCount + (credit.newSession ? 1 : 0),
    lastPlayedAt: credit.at,
  };
}

/** Human-friendly duration for the library, e.g. `2h 5m`, `14m`, `<1m`. */
export function formatPlayTime(ms: number): string {
  const minutes = Math.floor(ms / 60_000);
  if (minutes < 1) return ms > 0 ? "<1m" : "0m";
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export type PresenceEligibilityInput = {
  hasAccount: boolean;
  invisible: boolean;
  like: Pick<LikeRecord, "sharePresence" | "trackingEnabled"> | null;
  /** Firefox data-collection consent for browsing activity (always true on Chrome). */
  consent: boolean;
};

/** Presence is sent only with an account, not invisible, for a tracked like with sharing on. */
export function isPresenceEligible(input: PresenceEligibilityInput): boolean {
  return (
    input.hasAccount &&
    !input.invisible &&
    input.consent &&
    input.like != null &&
    input.like.trackingEnabled &&
    input.like.sharePresence
  );
}
