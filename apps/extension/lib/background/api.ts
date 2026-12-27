/** API client for the background, wired to the stored token. */
import { JamfulApiClient } from "@jamful/extension-api";
import { getConfiguredApiBaseOrNull } from "../runtime-config";
import { STORAGE_KEYS } from "../storage-keys";
import { BgError, getToken, setStored } from "./storage";

let client: JamfulApiClient | null = null;

let sessionLost: () => Promise<void> = async () => {};

/** What to do when the server no longer accepts the session. Set by account.ts, which needs this file itself. */
export function onSessionLost(handler: () => Promise<void>): void {
  sessionLost = handler;
}

async function onUnauthorized(token: string): Promise<void> {
  if ((await getToken()) === token) await sessionLost();
}

async function onTokenRefreshed(token: string, old: string): Promise<void> {
  // Not when they signed out while this was under way.
  if ((await getToken()) === old) await setStored({ [STORAGE_KEYS.accessToken]: token });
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
