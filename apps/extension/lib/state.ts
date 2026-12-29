/**
 * Shapes of everything stored in `browser.storage.local`, with defensive
 * coercers. Pure (no browser calls) so both the background and UI can use it.
 */
import type { FeedResponse, Me, SquadState, UserPreview } from "@jamful/shared";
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
  /** When `me` was last fetched from `/me`. */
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
  | { status: "active"; me: Me | null; sessionExpired: false };

/** With a Jamful account, rather than none or an anonymous one. */
export function hasSignedUp(account: AccountSnapshot): boolean {
  return account.status === "active" && !account.me?.anonymous;
}

export function accountSnapshot(token: unknown, stored: StoredAccount): AccountSnapshot {
  if (typeof token === "string" && token.length > 0) {
    return { status: "active", me: stored.me, sessionExpired: false };
  }
  return { status: "none", me: null, sessionExpired: stored.sessionExpired };
}

// ---- Saved games -------------------------------------------------------------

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

/** Something the account has not been told yet. */
export type PendingSave = {
  op: "save" | "remove";
  /** Also star it, or take a star off that the account's copy may still have. */
  curated?: boolean;
  /** New for every change, so an answer to an older one does not clear it. */
  id: string;
};

/** How the saved games on this browser stand with the account. Signed out, nothing is added to it. */
export type SavedSync = {
  signedIn: boolean;
  /** The account signed in, or the last one that was. `LikeRecord.inAccount` is about this one. */
  accountId: string | null;
  /** By game address. */
  outbox: Record<string, PendingSave>;
  /** When the account's list was last read. */
  fetchedAt: number | null;
  /** The account can take no more games (`SAVED_MAX_GAMES`). They are still saved here. */
  full: boolean;
  /**
   * There is an anonymous account. It only hears about curated games, through `curatedOutbox`. All of the
   * above is about a Jamful account, and stays as it was.
   */
  anonymous: boolean;
  curatedOutbox: Record<string, PendingSave>;
};

export function emptySavedSync(): SavedSync {
  return {
    signedIn: false,
    accountId: null,
    outbox: {},
    fetchedAt: null,
    full: false,
    anonymous: false,
    curatedOutbox: {},
  };
}

export function coerceSavedSync(raw: unknown): SavedSync {
  const v = raw as SavedSync | null | undefined;
  return v && typeof v === "object" && v.outbox && typeof v.outbox === "object" ? { ...emptySavedSync(), ...v } : emptySavedSync();
}

// ---- Avatar ------------------------------------------------------------------

export type StoredAvatar = {
  /** `packAvatar` output. */
  packed: string;
  /** The account does not have it yet. */
  dirty: boolean;
};

export function coerceStoredAvatar(raw: unknown): StoredAvatar | null {
  const v = raw as StoredAvatar | null | undefined;
  return v && typeof v === "object" && typeof v.packed === "string" ? { packed: v.packed, dirty: v.dirty === true } : null;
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
  startedAt: number;
  /** When the server last heard about it. Null when it has not, or was told it is over (Hidden). */
  sentAt: number | null;
  awaySince: number | null;
};

export function coerceVisit(raw: unknown): Visit | null {
  const v = raw as Visit | null | undefined;
  return v && typeof v === "object" && typeof v.url === "string" && typeof v.sid === "string" ? v : null;
}

/** A visit that is over and the server has not been told. Sent again until `until`. */
export type UnsentEnd = { sid: string; until: number };

export function coerceUnsentEnds(raw: unknown): UnsentEnd[] {
  return Array.isArray(raw)
    ? raw.filter((v): v is UnsentEnd => typeof v?.sid === "string" && typeof v.until === "number")
    : [];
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

/** Friends, and the people you follow: as many as were loaded, and where the rest starts (null: that is all). */
export type People = {
  friends: UserPreview[];
  following: UserPreview[];
  next: Record<PeopleList, string | null>;
};
export type PeopleList = "friends" | "following";
/** `next` is what asking for the page after it takes, null at the end. */
export type PeoplePage = { people: UserPreview[]; next: string | null };

export type FriendsCache = {
  data: People | null;
  fetchedAt: number | null;
  error: string | null;
};

export function emptyFriendsCache(): FriendsCache {
  return { data: null, fetchedAt: null, error: null };
}

export function coerceFriendsCache(raw: unknown): FriendsCache {
  if (!raw || typeof raw !== "object") return emptyFriendsCache();
  const v = raw as Record<string, unknown>;
  const data = v.data as People | null | undefined;
  const valid =
    !!data &&
    Array.isArray(data.friends) &&
    Array.isArray(data.following) &&
    !!data.next;
  return {
    data: valid ? data! : null,
    fetchedAt: typeof v.fetchedAt === "number" ? v.fetchedAt : null,
    error: typeof v.error === "string" && v.error ? v.error : null,
  };
}

// ---- Squad -------------------------------------------------------------------

export type SquadSnapshot = SquadState & {
  /** User-facing error from the last failed sync, or null. */
  error: string | null;
};

export function emptySquad(): SquadSnapshot {
  return { squad: null, invite: null, error: null };
}

export function coerceSquad(raw: unknown): SquadSnapshot {
  const v = raw as SquadSnapshot | null | undefined;
  return v && typeof v === "object" ? { squad: v.squad ?? null, invite: v.invite ?? null, error: v.error ?? null } : emptySquad();
}

/** The squad and move this browser last went along with, so each is followed once. */
export type FollowedMove = {
  squadId: string;
  moves: number;
  /** The squad's game then, or null when it had none yet. */
  url: string | null;
};

export function coerceFollowedMove(raw: unknown): FollowedMove | null {
  const v = raw as FollowedMove | null | undefined;
  return v && typeof v === "object" && typeof v.squadId === "string" && typeof v.moves === "number" ? v : null;
}

// ---- Signing in with Google, X or Bluesky --------------------------------------

export type OAuthFlow = {
  flow: string;
  verifier: string;
  /** Started with an account here, which it gives a way of signing in. */
  adding: boolean;
  expiresAt: number;
  /** Finished. Kept so that the page and the popup, which both report it, both hear that it worked. */
  done?: boolean;
};

export function coerceOAuthFlow(raw: unknown, now = Date.now()): OAuthFlow | null {
  const v = raw as OAuthFlow | null | undefined;
  return v && typeof v === "object" && typeof v.flow === "string" && v.expiresAt > now ? v : null;
}

/** How signing up or in ended. `created`: there was no Jamful account yet. */
export type SignedIn = { me: Me; created: boolean };

/** What the popup opens on because of a full page or the website: a screen, or how a sign-in there ended. */
export type PopupStart = "friends" | { signInError: string } | { created: true };

// ---- Email flow --------------------------------------------------------------

/**
 * A pending 6-digit email code flow. Stored locally (never sent anywhere but the
 * API) so the code step survives the popup closing. Cleared on success or cancel,
 * and ignored once expired.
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
