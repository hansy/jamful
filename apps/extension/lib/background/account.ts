/**
 * Account and session (background only). Signing up and signing in are the same
 * thing: an emailed code here, or Google, X or Bluesky in oauth.ts.
 */
import { browser } from "wxt/browser";
import { isJamfulApiError } from "@jamful/extension-api";
import {
  EMAIL_CODE_TTL_MS,
  type Me,
  type SessionResponse,
  type UsernameCheckResponse,
} from "@jamful/shared";
import { isPlausibleEmail, normalizeEmail, normalizeEmailCode, validateCustomUsername } from "@jamful/extension-core";
import { hasDataConsent } from "../permissions";
import { STORAGE_KEYS } from "../storage-keys";
import { coerceEmailFlow, coerceKeptFriendCode, emptyStoredAccount, type EmailFlow, type KeptFriendCode } from "../state";
import { apiClient, onSessionLost } from "./api";
import { adoptAvatar, avatarChanges } from "./avatar";
import { connectSaved, disconnectSaved, refreshSaved } from "./saved";
import { refreshSocial } from "./social";
import { leaveQuietly } from "./squad";
import { BgError, clearSocialState, getAccount, getAccountId, getStored, getToken, setAccount, setStored } from "./storage";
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

export async function installSession(session: SessionResponse): Promise<Me> {
  if (!session || typeof session.access_token !== "string" || !session.access_token || !session.user) {
    throw new BgError("auth_failed");
  }
  const me = session.user;
  const before = await getAccountId();
  if (before && before !== me.id) await signOut();
  await setStored({
    [STORAGE_KEYS.accessToken]: session.access_token,
    [STORAGE_KEYS.account]: { me, sessionExpired: false, meFetchedAt: Date.now() },
  });
  // Another way of signing in was added to the account already here.
  if (before === me.id) return me;
  await connectSaved(me.id);
  await adoptAvatar(me.avatar, "signing-in");
  void refreshSaved(0).catch(() => undefined);
  void evaluate({ resend: true });
  await addPendingFriend();
  void refreshSocial(0);
  return me;
}

/** Fetch `/v2/me` (also picks up a refreshed token). Null when there is no account. */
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
  await forgetSession(false);
  if (deleted) await disconnectSaved(true);
  void evaluate();
}

async function forgetSession(expired: boolean): Promise<void> {
  await browser.storage.local.remove([STORAGE_KEYS.accessToken, STORAGE_KEYS.emailFlow]);
  await setAccount({ ...emptyStoredAccount(), sessionExpired: expired });
  await clearSocialState();
  await disconnectSaved();
}

onSessionLost(() => forgetSession(true));

export async function deleteAccount(): Promise<void> {
  if (!(await getToken())) throw new BgError("no_account");
  await apiClient().deleteAccount();
  await signOut(true);
}

export async function checkUsername(name: string): Promise<UsernameCheckResponse> {
  const v = validateCustomUsername(String(name ?? ""));
  if (!v.ok) return { available: false, reason: v.reason === "reserved" ? "reserved" : "invalid" };
  return apiClient().checkUsername(v.username);
}

export async function claimUsername(username: string): Promise<Me> {
  const v = validateCustomUsername(String(username ?? ""));
  if (!v.ok) throw new BgError(v.reason === "reserved" ? "username_reserved" : "username_invalid");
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

export async function confirmSignIn(rawCode: string): Promise<Me> {
  const flow = coerceEmailFlow(await getStored(STORAGE_KEYS.emailFlow));
  if (!flow) throw new BgError("email_flow_missing");
  const code = normalizeEmailCode(String(rawCode ?? ""));
  if (!code) throw new BgError("code_invalid");
  const me = await installSession(await apiClient().verifyEmailSignIn(flow.email, code));
  await cancelSignIn();
  return me;
}

export async function cancelSignIn(): Promise<void> {
  await browser.storage.local.remove(STORAGE_KEYS.emailFlow);
}

// ---- Friend codes -------------------------------------------------------------------

/** Accepting someone's link signed out: their code is kept, and used by signing up. */
export async function keepFriendCode(code: string): Promise<void> {
  const kept: KeptFriendCode = { code, at: Date.now() };
  await setStored({ [STORAGE_KEYS.pendingFriendCode]: kept });
}

/** Tried again when the popup next opens, unless the server gave an answer. True if it added someone. */
export async function addPendingFriend(): Promise<boolean> {
  const kept = coerceKeptFriendCode(await getStored(STORAGE_KEYS.pendingFriendCode));
  if (!kept || !(await getToken())) return false;
  let added = false;
  try {
    ({ added } = await apiClient().addFriend(kept.code));
  } catch (error) {
    if (!isJamfulApiError(error) || error.status >= 500 || error.status === 429) return false;
  }
  await browser.storage.local.remove(STORAGE_KEYS.pendingFriendCode);
  return added;
}
