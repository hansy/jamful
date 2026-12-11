/** Account, session, X and email flows (background only). */
import { browser } from "wxt/browser";
import {
  EMAIL_CODE_TTL_MS,
  type FriendRequestPolicy,
  type Me,
  type SessionResponse,
  type UsernameCheckResponse,
} from "@jamful/shared";
import { isPlausibleEmail, normalizeEmail, normalizeEmailCode, validateCustomUsername } from "@jamful/extension-core";
import type { XAuthResult } from "../messages";
import { hasDataConsent } from "../permissions";
import { createPkcePair } from "../pkce";
import { STORAGE_KEYS } from "../storage-keys";
import { coerceEmailFlow, emptyStoredAccount, type EmailFlow } from "../state";
import { userFriendlyOAuthError } from "../user-facing-errors";
import { apiClient } from "./api";
import { ensureSocialAlarms, refreshFeed } from "./feed";
import { BgError, clearSocialState, getAccount, getStored, getToken, setAccount, setStored } from "./storage";
import { evaluate, stopPresenceForToken } from "./tracker";

/** Refresh `Me` at most this often on background start-up (alarms refresh it too). */
const ME_STALE_MS = 6 * 60 * 60 * 1000;

let ensureInFlight: Promise<Me> | null = null;

async function storeMe(me: Me): Promise<void> {
  const account = await getAccount();
  await setAccount({ ...account, me, sessionExpired: false, meFetchedAt: Date.now() });
}

/**
 * Install a session from any sign-in path. Stops presence for the previous
 * session if the account changes, clears social caches, refreshes the feed.
 */
export async function installSession(session: SessionResponse): Promise<{ me: Me; switchedAccount: boolean }> {
  if (!session || typeof session.access_token !== "string" || !session.access_token || !session.user) {
    throw new BgError("auth_failed");
  }
  const previousToken = await getToken();
  const previousMe = (await getAccount()).me;
  const switchedAccount = !!previousToken && (!previousMe || previousMe.id !== session.user.id);
  if (previousToken && previousToken !== session.access_token && switchedAccount) {
    await stopPresenceForToken(previousToken);
    await clearSocialState();
  }
  await setStored({
    [STORAGE_KEYS.accessToken]: session.access_token,
    [STORAGE_KEYS.account]: { me: session.user, sessionExpired: false, meFetchedAt: Date.now() },
  });
  await ensureSocialAlarms();
  void refreshFeed(true);
  void evaluate({ forceHeartbeat: true });
  return { me: session.user, switchedAccount };
}

/**
 * Return the current account, creating an anonymous one on first use.
 * Single-flight: concurrent callers share one `POST /v2/auth/anonymous`.
 */
export function ensureAccount(): Promise<Me> {
  if (ensureInFlight) return ensureInFlight;
  ensureInFlight = (async () => {
    const token = await getToken();
    if (token) {
      const account = await getAccount();
      if (account.me) return account.me;
      const me = await refreshMe();
      if (me) return me;
      if (await getToken()) throw new BgError("network_error");
      // Token was rejected (401); fall through and create a new account.
    }
    if (!(await hasDataConsent("authenticationInfo"))) throw new BgError("consent_required");
    const session = await apiClient().createAnonymousSession();
    return (await installSession(session)).me;
  })().finally(() => {
    ensureInFlight = null;
  });
  return ensureInFlight;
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

/** On background start: refresh `Me` when stale (covers v1 tokens with no cached `Me`). */
export async function refreshMeIfStale(): Promise<void> {
  if (!(await getToken())) return;
  const account = await getAccount();
  if (account.me && account.meFetchedAt && Date.now() - account.meFetchedAt < ME_STALE_MS) return;
  await refreshMe().catch(() => undefined);
}

/** Forget the session on this browser. Likes and settings stay. */
export async function signOut(): Promise<void> {
  const token = await getToken();
  if (token) await stopPresenceForToken(token);
  await browser.storage.local.remove([STORAGE_KEYS.accessToken, STORAGE_KEYS.emailFlow]);
  await setAccount(emptyStoredAccount());
  await clearSocialState();
  await ensureSocialAlarms();
  void evaluate();
}

export async function deleteAccount(): Promise<void> {
  const token = await getToken();
  if (!token) throw new BgError("no_account");
  await apiClient().stopPresence().catch(() => undefined);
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

// ---- X (PKCE + identity.launchWebAuthFlow) -------------------------------------

/**
 * `link`: link X to the current account (creates nothing if none exists; the
 * server then creates or returns the X-linked account). `recover`: sign in to
 * the account linked to this X user.
 * Runs in the background so it survives the popup closing when the auth window opens.
 */
export async function runXAuth(mode: "link" | "recover"): Promise<XAuthResult> {
  if (!(await hasDataConsent("authenticationInfo"))) throw new BgError("consent_required");
  const client = apiClient();
  const redirect_uri = browser.identity.getRedirectURL();
  const state = crypto.randomUUID();
  const { verifier, challenge } = await createPkcePair();
  const { authorization_url } = await client.getXAuthorizationUrl({ code_challenge: challenge, state, redirect_uri });

  let responseUrl: string | undefined;
  try {
    responseUrl = await browser.identity.launchWebAuthFlow({ url: authorization_url, interactive: true });
  } catch {
    throw new BgError("auth_cancelled");
  }
  if (!responseUrl) throw new BgError("auth_cancelled");
  const r = new URL(responseUrl);
  const err = r.searchParams.get("error");
  if (err) {
    throw new BgError(err === "access_denied" ? "auth_cancelled" : "x_auth_failed", userFriendlyOAuthError(err));
  }
  if (r.searchParams.get("state") !== state) throw new BgError("auth_failed");
  const code = r.searchParams.get("code");
  if (!code) throw new BgError("auth_failed");

  const session = await client.exchangeXToken(
    { code, code_verifier: verifier, redirect_uri },
    { link: mode === "link" },
  );
  return installSession(session);
}

// ---- Email codes ------------------------------------------------------------------

async function readEmailFlow(): Promise<EmailFlow | null> {
  return coerceEmailFlow(await getStored(STORAGE_KEYS.emailFlow));
}

export async function startEmailFlow(purpose: EmailFlow["purpose"], rawEmail: string): Promise<EmailFlow> {
  const email = normalizeEmail(String(rawEmail ?? ""));
  if (!isPlausibleEmail(email)) throw new BgError("email_invalid");
  if (purpose === "verify") {
    if (!(await getToken())) throw new BgError("no_account");
    await apiClient().startEmailVerification(email);
  } else if (purpose === "recover") {
    if (!(await hasDataConsent("authenticationInfo"))) throw new BgError("consent_required");
    await apiClient().startEmailRecovery(email);
  } else {
    throw new BgError("invalid_request");
  }
  const now = Date.now();
  const flow: EmailFlow = { purpose, email, startedAt: now, expiresAt: now + EMAIL_CODE_TTL_MS };
  await setStored({ [STORAGE_KEYS.emailFlow]: flow });
  return flow;
}

export async function confirmEmailFlow(rawCode: string): Promise<{ me: Me; switchedAccount: boolean }> {
  const flow = await readEmailFlow();
  if (!flow) throw new BgError("email_flow_missing");
  const code = normalizeEmailCode(String(rawCode ?? ""));
  if (!code) throw new BgError("code_invalid");
  let result: { me: Me; switchedAccount: boolean };
  if (flow.purpose === "verify") {
    const me = await apiClient().verifyEmail(flow.email, code);
    await storeMe(me);
    result = { me, switchedAccount: false };
  } else {
    const session = await apiClient().verifyEmailRecovery(flow.email, code);
    result = await installSession(session);
  }
  await browser.storage.local.remove(STORAGE_KEYS.emailFlow);
  return result;
}

export async function cancelEmailFlow(): Promise<void> {
  await browser.storage.local.remove(STORAGE_KEYS.emailFlow);
}
