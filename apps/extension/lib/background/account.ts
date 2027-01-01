/**
 * Account and session (background only). The first time someone needs the server
 * they get an anonymous account, without being asked anything. Signing up, which
 * makes it a Jamful account, and signing in are the same thing: an emailed code
 * here, or Google, X or Bluesky in oauth.ts.
 */
import { browser } from "wxt/browser";
import { isJamfulApiError } from "@jamful/extension-api";
import {
  EMAIL_CODE_TTL_MS,
  type Me,
  type OAuthProvider,
  type SessionResponse,
  type UsernameCheckResponse,
} from "@jamful/shared";
import { isPlausibleEmail, normalizeEmail, normalizeEmailCode, validateUsername } from "@jamful/extension-core";
import { hasDataConsent } from "../permissions";
import { STORAGE_KEYS } from "../storage-keys";
import { coerceEmailFlow, emptyStoredAccount, type EmailFlow, type SignedIn } from "../state";
import { apiClient, onSessionLost } from "./api";
import { adoptAvatar, avatarChanges } from "./avatar";
import { connectAnonymous, connectSaved, disconnectSaved, flushSaved, refreshSaved } from "./saved";
import { refreshSocial } from "./social";
import { leaveQuietly } from "./squad";
import { record } from "./stats";
import { BgError, clearPeople, clearSocialState, createQueue, getAccount, getAccountId, getStored, getToken, setAccount, setStored } from "./storage";
import { endVisit, evaluate } from "./visit";

/** Refresh `Me` at most this often, when the background starts. */
const ME_STALE_MS = 24 * 60 * 60 * 1000;
/** The same when the popup opens: Hidden may have been chosen in another browser. */
export const ME_LOOKING_STALE_MS = 10 * 60 * 1000;

async function storeMe(me: Me): Promise<void> {
  // The answer to something asked before signing out, or as someone else, comes too late.
  if ((await getAccountId()) !== me.id) return;
  await setAccount({ me, sessionExpired: false, meFetchedAt: Date.now() });
}

/** One new session at a time, so that two never both make an account, or replace each other's. */
export const sessions = createQueue();

/** Before anything that needs the server. Does nothing when there is an account. */
export async function ensureAccount(): Promise<void> {
  if (await getToken()) return;
  await sessions(async () => {
    if (await getToken()) return;
    if (!(await hasDataConsent("personallyIdentifyingInfo"))) throw new BgError("consent_required");
    await installSession(await apiClient().createAnonymousAccount());
  });
}

/**
 * Something that needs an account. The server removes an anonymous one with nothing in it when it goes
 * unused for a month. They never knew they had it, so they get another rather than an error.
 */
export async function withAccount<T>(work: () => Promise<T>): Promise<T> {
  await ensureAccount();
  const anonymous = await hasAnonymousAccount();
  try {
    return await work();
  } catch (error) {
    if (!anonymous || !isJamfulApiError(error) || error.status !== 401 || (await getToken())) throw error;
    await ensureAccount();
    return work();
  }
}

export async function hasAnonymousAccount(): Promise<boolean> {
  return (await getToken()) != null && (await getAccount()).me?.anonymous === true;
}

/** Run it in `sessions`. */
export async function installSession(session: SessionResponse, method?: "email" | OAuthProvider): Promise<SignedIn> {
  if (!session || typeof session.access_token !== "string" || !session.access_token || !session.user) {
    throw new BgError("auth_failed");
  }
  const me = session.user;
  const signedIn = { me, created: session.created === true };
  const before = await getAccountId();
  const wasAnonymous = await hasAnonymousAccount();
  if (before && before !== me.id) {
    // The server put what the anonymous account had into this one, its place in a squad too.
    if (wasAnonymous) await clearPeople();
    else await signOut();
  }
  await setStored({
    [STORAGE_KEYS.accessToken]: session.access_token,
    [STORAGE_KEYS.account]: { me, sessionExpired: false, meFetchedAt: Date.now() },
  });
  // Another way of signing in was added to the account already here.
  const added = before === me.id && !wasAnonymous;
  if (method) record(added ? "sign_in_added" : "signed_in", added ? { method } : { method, created: signedIn.created });
  if (added) return signedIn;
  await (me.anonymous ? connectAnonymous() : connectSaved(me.id));
  await adoptAvatar(me.avatar, "signing-in");
  void refreshSaved(0).catch(() => undefined);
  void evaluate({ resend: true });
  void refreshSocial(0);
  return signedIn;
}

/** Fetch `/me` (also picks up a refreshed token). Null when there is no account. */
export async function refreshMe(): Promise<Me | null> {
  if (!(await getToken())) return null;
  const changes = avatarChanges();
  try {
    const me = await apiClient().getMe();
    const was = (await getAccount()).me?.hidden;
    await storeMe(me);
    // Chosen in another browser, where the server ended what this one had told it.
    if (was !== undefined && was !== me.hidden) void evaluate({ resend: true });
    // One made here while this was under way is newer.
    if (changes === avatarChanges() && (await getAccountId()) === me.id) await adoptAvatar(me.avatar, "refresh");
    return me;
  } catch (error) {
    if (!(await getToken())) return null; // 401 cleared the session
    throw error;
  }
}

export async function refreshMeIfStale(staleMs = ME_STALE_MS): Promise<void> {
  if (!(await getToken())) return;
  const account = await getAccount();
  if (account.me && account.meFetchedAt && Date.now() - account.meFetchedAt < staleMs) return;
  await refreshMe().catch(() => undefined);
}

/** Forget the session on this browser. Saved games, the avatar and settings stay. */
export async function signOut(deleted = false): Promise<void> {
  if (!deleted) await Promise.all([endVisit(), leaveQuietly()]);
  await forgetSession(false, deleted);
  void evaluate();
}

async function forgetSession(expired: boolean, deleted = false): Promise<void> {
  await browser.storage.local.remove([STORAGE_KEYS.accessToken, STORAGE_KEYS.emailFlow]);
  await setAccount({ ...emptyStoredAccount(), sessionExpired: expired });
  await clearSocialState();
  await disconnectSaved(deleted);
}

onSessionLost(() => forgetSession(true));

export async function deleteAccount(): Promise<void> {
  if (!(await getToken())) throw new BgError("no_account");
  await apiClient().deleteAccount();
  await signOut(true);
}

export async function checkUsername(name: string): Promise<UsernameCheckResponse> {
  const v = validateUsername(String(name ?? ""));
  if (!v.ok) return { available: false, reason: "invalid" };
  return apiClient().checkUsername(v.username);
}

export async function claimUsername(username: string): Promise<Me> {
  const v = validateUsername(String(username ?? ""));
  if (!v.ok) throw new BgError("username_invalid");
  const me = await apiClient().setUsername(v.username);
  await storeMe(me);
  return me;
}

/** Kept by the server, so that it holds in every browser they are signed in on. */
export async function setHidden(hidden: boolean): Promise<Me> {
  const me = await apiClient().setHidden(hidden);
  await storeMe(me);
  await evaluate({ resend: true });
  return me;
}

export async function disconnectBluesky(): Promise<Me> {
  const me = await apiClient().disconnectBluesky();
  await storeMe(me);
  return me;
}

// ---- Email codes ------------------------------------------------------------------

export async function startSignIn(rawEmail: string): Promise<EmailFlow> {
  const email = normalizeEmail(String(rawEmail ?? ""));
  if (!isPlausibleEmail(email)) throw new BgError("email_invalid");
  if (!(await hasDataConsent("authenticationInfo"))) throw new BgError("consent_required");
  await apiClient().startEmailSignIn(email);
  const now = Date.now();
  const flow: EmailFlow = { email, startedAt: now, expiresAt: now + EMAIL_CODE_TTL_MS };
  await setStored({ [STORAGE_KEYS.emailFlow]: flow });
  return flow;
}

/** To do before signing in, which may put the anonymous account's games in another one. */
export async function beforeSigningIn(): Promise<void> {
  if (await hasAnonymousAccount()) await flushSaved().catch(() => undefined);
}

export async function confirmSignIn(rawCode: string): Promise<SignedIn> {
  const flow = coerceEmailFlow(await getStored(STORAGE_KEYS.emailFlow));
  if (!flow) throw new BgError("email_flow_missing");
  const code = normalizeEmailCode(String(rawCode ?? ""));
  if (!code) throw new BgError("code_invalid");
  await beforeSigningIn();
  const signedIn = await sessions(async () => installSession(await apiClient().verifyEmailSignIn(flow.email, code), "email"));
  await cancelSignIn();
  return signedIn;
}

export async function cancelSignIn(): Promise<void> {
  await browser.storage.local.remove(STORAGE_KEYS.emailFlow);
}
