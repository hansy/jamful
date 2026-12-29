/**
 * Signing in with Google, X or Bluesky, in a tab (background only). The steps
 * are in packages/shared/src/social.ts.
 */
import { browser } from "wxt/browser";
import { isJamfulApiError } from "@jamful/extension-api";
import { OAUTH_DONE_PATH, OAUTH_FLOW_TTL_MS, OAUTH_PROVIDERS, type OAuthProvider } from "@jamful/shared";
import { SITE_ORIGIN } from "../build-flags";
import { hasDataConsent } from "../permissions";
import { coerceOAuthFlow, type SignedIn } from "../state";
import { STORAGE_KEYS } from "../storage-keys";
import { beforeSigningIn, cancelSignIn, hasAnonymousAccount, installSession, sessions } from "./account";
import { apiClient } from "./api";
import { BgError, getStored, getToken, setStored } from "./storage";

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");

export async function startOAuth(provider: OAuthProvider, handle: string | undefined): Promise<void> {
  if (!OAUTH_PROVIDERS.includes(provider)) throw new BgError("invalid_request");
  if (!(await hasDataConsent("authenticationInfo"))) throw new BgError("consent_required");
  const verifier = base64url(crypto.getRandomValues(new Uint8Array(32)));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
  const adding = (await getToken()) != null;
  const { flow, authorization_url } = await apiClient().startOAuth({
    provider,
    claim_challenge: base64url(new Uint8Array(digest)),
    ...(provider === "bluesky" && handle ? { handle } : {}),
  });
  await setStored({
    [STORAGE_KEYS.oauthFlow]: { flow, verifier, adding, expiresAt: Date.now() + OAUTH_FLOW_TTL_MS },
  });
  await browser.tabs.create({ url: authorization_url, active: true });
}

export async function isWaitingFor(flowId: string): Promise<boolean> {
  const flow = coerceOAuthFlow(await getStored(STORAGE_KEYS.oauthFlow));
  return flow?.flow === flowId && !flow.done;
}

/** Finish a sign-in this browser started. Null when that already happened. */
export async function claimOAuth(flowId: string, code: string): Promise<SignedIn | null> {
  await beforeSigningIn();
  // The website and the popup can report the same sign-in at the same time.
  return sessions(async () => {
    const flow = coerceOAuthFlow(await getStored(STORAGE_KEYS.oauthFlow));
    if (flow?.flow !== flowId) throw new BgError("sign_in_failed");
    if (flow.done) return null;
    try {
      // An anonymous account may have been made since it was started.
      const withAccount = flow.adding || (await hasAnonymousAccount());
      const session = await apiClient().claimOAuth({ flow: flow.flow, code, claim_verifier: flow.verifier }, withAccount);
      await setStored({ [STORAGE_KEYS.oauthFlow]: { ...flow, verifier: "", done: true } });
      const signedIn = await installSession(session);
      await cancelSignIn(); // an email code they were waiting for before choosing this
      return signedIn;
    } catch (error) {
      // A code works once, whatever came of it. Only when the server never got to it is it worth another try.
      if (isJamfulApiError(error) && error.status < 500 && error.status !== 429) {
        await browser.storage.local.remove(STORAGE_KEYS.oauthFlow);
      }
      throw error;
    }
  });
}

/** The popup was opened on this tab. If it is where a sign-in ended, finish that sign-in. */
export async function claimOAuthFromTab(tabId: number): Promise<SignedIn | null> {
  const tab = await browser.tabs.get(tabId).catch(() => undefined);
  if (!tab?.url) return null;
  const url = new URL(tab.url);
  if (url.origin !== SITE_ORIGIN || url.pathname.replace(/\/+$/, "") !== OAUTH_DONE_PATH) return null;
  const params = new URLSearchParams(url.hash.slice(1));
  const flow = params.get("flow");
  const code = params.get("code");
  // The page also stays open, or is reloaded, long after its sign-in was finished or forgotten.
  if (!flow || !code || coerceOAuthFlow(await getStored(STORAGE_KEYS.oauthFlow))?.flow !== flow) return null;
  return claimOAuth(flow, code);
}
