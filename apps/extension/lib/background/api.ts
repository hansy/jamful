/** API client for the background, wired to the stored token. */
import { JamfulApiClient } from "@jamful/extension-api";
import { getConfiguredApiBaseOrNull } from "../runtime-config";
import { STORAGE_KEYS } from "../storage-keys";
import { BgError, clearSocialState, getAccount, getToken, setAccount, setStored } from "./storage";
import { browser } from "wxt/browser";

let client: JamfulApiClient | null = null;

/** Called when the server rejects the stored token: drop the session, keep likes. */
async function onUnauthorized(token: string): Promise<void> {
  const current = await getToken();
  if (current !== token) return;
  await browser.storage.local.remove(STORAGE_KEYS.accessToken);
  const account = await getAccount();
  await setAccount({ ...account, me: null, sessionExpired: true, meFetchedAt: null });
  await clearSocialState();
}

async function onTokenRefreshed(token: string): Promise<void> {
  await setStored({ [STORAGE_KEYS.accessToken]: token });
}

export function apiClient(): JamfulApiClient {
  if (client) return client;
  const baseUrl = getConfiguredApiBaseOrNull();
  if (!baseUrl) throw new BgError("not_configured");
  client = new JamfulApiClient({
    baseUrl,
    getToken,
    onUnauthorized,
    onTokenRefreshed,
  });
  return client;
}

/** Client that sends a specific token (used to stop presence for a session being replaced). */
export function apiClientWithToken(token: string): JamfulApiClient {
  const baseUrl = getConfiguredApiBaseOrNull();
  if (!baseUrl) throw new BgError("not_configured");
  return new JamfulApiClient({ baseUrl, getToken: () => token, timeoutMs: 5_000 });
}
