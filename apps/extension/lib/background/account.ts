/** Account and session (background only). Signing up and signing in are the same emailed code. */
import { browser } from "wxt/browser";
import {
  EMAIL_CODE_TTL_MS,
  type FriendRequestPolicy,
  type Me,
  type SessionResponse,
  type UsernameCheckResponse,
} from "@jamful/shared";
import { isPlausibleEmail, normalizeEmail, normalizeEmailCode, validateCustomUsername } from "@jamful/extension-core";
import { hasDataConsent } from "../permissions";
import { STORAGE_KEYS } from "../storage-keys";
import { coerceEmailFlow, emptyStoredAccount, type EmailFlow } from "../state";
import { apiClient } from "./api";
import { refreshSocial } from "./social";
import { BgError, clearSocialState, getAccount, getStored, getToken, setAccount, setStored } from "./storage";
import { endVisit, evaluate } from "./visit";

/** Refresh `Me` at most this often, when the background starts. */
const ME_STALE_MS = 24 * 60 * 60 * 1000;

async function storeMe(me: Me): Promise<void> {
  const account = await getAccount();
  await setAccount({ ...account, me, sessionExpired: false, meFetchedAt: Date.now() });
}

async function installSession(session: SessionResponse): Promise<Me> {
  if (!session || typeof session.access_token !== "string" || !session.access_token || !session.user) {
    throw new BgError("auth_failed");
  }
  if (await getToken()) await signOut();
  await setStored({
    [STORAGE_KEYS.accessToken]: session.access_token,
    [STORAGE_KEYS.account]: { me: session.user, sessionExpired: false, meFetchedAt: Date.now() },
  });
  // You turn from an anonymous visitor into yourself in the room you are in.
  void evaluate({ resend: true });
  await acceptPendingInvite();
  void refreshSocial(0);
  return session.user;
}

/** Fetch `/v2/me` (also picks up a refreshed token). Null when there is no account. */
export async function refreshMe(): Promise<Me | null> {
  if (!(await getToken())) return null;
  try {
    const me = await apiClient().getMe();
    if (await getToken()) await storeMe(me);
    return me;
  } catch (error) {
    if (!(await getToken())) return null; // 401 cleared the session
    throw error;
  }
}

export async function refreshMeIfStale(): Promise<void> {
  if (!(await getToken())) return;
  const account = await getAccount();
  if (account.me && account.meFetchedAt && Date.now() - account.meFetchedAt < ME_STALE_MS) return;
  await refreshMe().catch(() => undefined);
}

/** Forget the session on this browser. Likes and settings stay. */
export async function signOut(): Promise<void> {
  await endVisit();
  await browser.storage.local.remove([STORAGE_KEYS.accessToken, STORAGE_KEYS.emailFlow]);
  await setAccount(emptyStoredAccount());
  await clearSocialState();
  void evaluate();
}

export async function deleteAccount(): Promise<void> {
  if (!(await getToken())) throw new BgError("no_account");
  await apiClient().deleteAccount();
  await signOut();
}

export async function setFriendPolicy(policy: FriendRequestPolicy): Promise<Me> {
  if (policy !== "anyone" && policy !== "invite_only") throw new BgError("invalid_request");
  const me = await apiClient().updateSettings({ friend_requests: policy });
  await storeMe(me);
  return me;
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

// ---- Invites ------------------------------------------------------------------------

/** Accepting an invite signed out: kept, and accepted by signing up. */
export async function keepInvite(code: string): Promise<void> {
  await setStored({ [STORAGE_KEYS.pendingInvite]: code });
}

async function acceptPendingInvite(): Promise<void> {
  const code = await getStored(STORAGE_KEYS.pendingInvite);
  if (typeof code !== "string") return;
  await browser.storage.local.remove(STORAGE_KEYS.pendingInvite);
  await apiClient().acceptInvite(code).catch(() => undefined);
}
