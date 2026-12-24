/**
 * Shapes of everything stored in `browser.storage.local`, with defensive
 * coercers. Pure (no browser calls) so both the background and UI can use it.
 */
import type { FeedResponse, FriendsResponse, Me } from "@jamful/shared";
import {
  coerceFeedResponse,
  coerceLikeRecord,
  coercePlayState,
  type LikeRecord,
  type PlayState,
} from "@jamful/extension-core";

// ---- Account ---------------------------------------------------------------

export type StoredAccount = {
  /** Last known `Me`. Null until fetched or when there is no account. */
  me: Me | null;
  /** True when the server rejected the stored token (401). The UI should offer recovery. */
  sessionExpired: boolean;
  /** When `me` was last fetched from `/v2/me`. */
  meFetchedAt: number | null;
};

export function emptyStoredAccount(): StoredAccount {
  return { me: null, sessionExpired: false, meFetchedAt: null };
}

function coerceMe(raw: unknown): Me | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  if (typeof v.id !== "string" || typeof v.username !== "string") return null;
  return v as unknown as Me;
}

export function coerceStoredAccount(raw: unknown): StoredAccount {
  if (!raw || typeof raw !== "object") return emptyStoredAccount();
  const v = raw as Record<string, unknown>;
  return {
    me: coerceMe(v.me),
    sessionExpired: v.sessionExpired === true,
    meFetchedAt: typeof v.meFetchedAt === "number" ? v.meFetchedAt : null,
  };
}

/** What the UI sees about the account. */
export type AccountSnapshot =
  | { status: "none"; me: null; sessionExpired: boolean }
  /** A token exists; `me` may still be null right after a v1 migration until `/v2/me` returns. */
  | { status: "active"; me: Me | null; sessionExpired: false };

export function accountSnapshot(token: unknown, stored: StoredAccount): AccountSnapshot {
  if (typeof token === "string" && token.length > 0) {
    return { status: "active", me: stored.me, sessionExpired: false };
  }
  return { status: "none", me: null, sessionExpired: stored.sessionExpired };
}

// ---- Likes -----------------------------------------------------------------

export type StoredLikes = {
  version: 1;
  items: Record<string, LikeRecord>;
};

export function emptyStoredLikes(): StoredLikes {
  return { version: 1, items: {} };
}

export function coerceStoredLikes(raw: unknown): StoredLikes {
  const out = emptyStoredLikes();
  if (!raw || typeof raw !== "object") return out;
  const items = (raw as Record<string, unknown>).items;
  if (!items || typeof items !== "object") return out;
  for (const value of Object.values(items as Record<string, unknown>)) {
    const rec = coerceLikeRecord(value);
    if (rec) out.items[rec.id] = rec;
  }
  return out;
}

/** Likes as a list, most recently liked first. */
export function likesList(stored: StoredLikes): LikeRecord[] {
  return Object.values(stored.items).sort((a, b) => b.likedAt - a.likedAt);
}

// ---- Play state ------------------------------------------------------------

export { coercePlayState, type PlayState };

// ---- Visit -------------------------------------------------------------------

/** Being on a game. See lib/background/visit.ts. */
export type Visit = {
  /** The game's own address. */
  url: string;
  title: string;
  /** Random, new for every visit. Known only to this browser and the server. */
  sid: string;
  tabId: number;
  /** Friends may see it too: a liked game with sharing on. */
  share: boolean;
  startedAt: number;
  /** When the server last heard about it, or null if it has not yet. */
  sentAt: number | null;
  awaySince: number | null;
};

export function coerceVisit(raw: unknown): Visit | null {
  const v = raw as Visit | null | undefined;
  return v && typeof v === "object" && typeof v.url === "string" && typeof v.sid === "string" ? v : null;
}

// ---- Muted people ------------------------------------------------------------

/** Kept on this browser only. */
export type MutedPerson = { id: string; username: string };

export function coerceMuted(raw: unknown): MutedPerson[] {
  return Array.isArray(raw) ? raw.filter((m) => typeof m?.id === "string" && typeof m?.username === "string") : [];
}

// ---- Feed cache --------------------------------------------------------------

export type FeedCache = {
  /** Null until the first successful fetch (or when there is no account). */
  feed: FeedResponse | null;
  fetchedAt: number | null;
  /** User-facing error from the last failed refresh, or null. */
  error: string | null;
};

export function emptyFeedCache(): FeedCache {
  return { feed: null, fetchedAt: null, error: null };
}

export function coerceFeedCache(raw: unknown): FeedCache {
  if (!raw || typeof raw !== "object") return emptyFeedCache();
  const v = raw as Record<string, unknown>;
  return {
    feed: coerceFeedResponse(v.feed),
    fetchedAt: typeof v.fetchedAt === "number" ? v.fetchedAt : null,
    error: typeof v.error === "string" && v.error ? v.error : null,
  };
}

// ---- Friends cache -----------------------------------------------------------

export type FriendsCache = {
  data: FriendsResponse | null;
  fetchedAt: number | null;
  error: string | null;
};

export function emptyFriendsCache(): FriendsCache {
  return { data: null, fetchedAt: null, error: null };
}

export function coerceFriendsCache(raw: unknown): FriendsCache {
  if (!raw || typeof raw !== "object") return emptyFriendsCache();
  const v = raw as Record<string, unknown>;
  const data = v.data as FriendsResponse | null | undefined;
  const valid =
    !!data &&
    Array.isArray(data.friends) &&
    Array.isArray(data.incoming) &&
    Array.isArray(data.outgoing);
  return {
    data: valid ? data! : null,
    fetchedAt: typeof v.fetchedAt === "number" ? v.fetchedAt : null,
    error: typeof v.error === "string" && v.error ? v.error : null,
  };
}

// ---- Email flow --------------------------------------------------------------

/**
 * A pending 6-digit email code flow. Stored locally (never sent anywhere but the
 * API) so the code step survives the popup closing. Cleared on success, cancel
 * or expiry.
 */
export type EmailFlow = {
  email: string;
  startedAt: number;
  /** After this the code is expired and the flow is ignored. */
  expiresAt: number;
};

export function coerceEmailFlow(raw: unknown, now = Date.now()): EmailFlow | null {
  if (!raw || typeof raw !== "object") return null;
  const v = raw as Record<string, unknown>;
  if (
    typeof v.email !== "string" ||
    typeof v.startedAt !== "number" ||
    typeof v.expiresAt !== "number"
  ) {
    return null;
  }
  if (v.expiresAt <= now) return null;
  return { email: v.email, startedAt: v.startedAt, expiresAt: v.expiresAt };
}
