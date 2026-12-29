import { JoseKey } from "@atproto/jwk-jose";
import {
  AtprotoDohHandleResolver,
  OAuthClient,
  OAuthResponseError,
  type InternalStateData,
  type OAuthClientMetadataInput,
  type Session,
} from "@atproto/oauth-client";
import { ApiError } from "../http";
import { logWorkerError } from "../public-errors";
import {
  CURATED_COLLECTION,
  FOLLOW_COLLECTION,
  FRIEND_COLLECTION,
  PRIVATE_SPACE_KEY,
  PRIVATE_SPACE_TYPE,
  SAVED_COLLECTION,
  type AtprotoConfig,
  type ClientConfig,
} from "./config";
import { open, seal } from "./crypto";

/** Jamful as a guest in someone's own AT Protocol account, on Bluesky or any other host. */

export const CLIENT_METADATA_PATH = "/v2/oauth/client-metadata.json";

/** Only what Jamful writes. Never posts, likes, messages or the rest of the account. */
const PUBLIC_SCOPE = `atproto repo:${FOLLOW_COLLECTION} repo:${CURATED_COLLECTION}`;
const PRIVATE_SCOPE =
  `space:${PRIVATE_SPACE_TYPE}?skey=${PRIVATE_SPACE_KEY}` +
  `&collection=${SAVED_COLLECTION}&collection=${FRIEND_COLLECTION}&manage=create&manage=delete`;

const TIMEOUT_MS = 15_000;

/** Where nearly every account signs in. The page there asks which one. */
const BLUESKY_HOST = "https://bsky.social";

async function signingKeyOf(client: ClientConfig): Promise<JoseKey | null> {
  return client.signingKey ? JoseKey.fromImportable(client.signingKey, "jamful") : null;
}

/** Served at `CLIENT_METADATA_PATH`, whose address is also Jamful's client id. */
export async function clientMetadata(client: ClientConfig): Promise<OAuthClientMetadataInput> {
  const key = await signingKeyOf(client);
  const { apiUrl, siteUrl } = client;
  const scope = `${PUBLIC_SCOPE} ${PRIVATE_SCOPE}`;
  const redirectUri = `${apiUrl}/v2/auth/oauth/bluesky/callback`;
  // Hosts can't read the file on a local server. For those, the id itself says it all.
  if (!key) {
    return {
      client_id: `http://localhost?${new URLSearchParams({ scope, redirect_uri: redirectUri })}`,
      redirect_uris: [redirectUri],
      scope,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      application_type: "native",
      token_endpoint_auth_method: "none",
      dpop_bound_access_tokens: true,
    } as OAuthClientMetadataInput;
  }
  return {
    client_id: `${apiUrl}${CLIENT_METADATA_PATH}`,
    client_name: "Jamful",
    tos_uri: `${siteUrl}/tos`,
    policy_uri: `${siteUrl}/privacy`,
    redirect_uris: [redirectUri],
    scope,
    grant_types: ["authorization_code", "refresh_token"],
    response_types: ["code"],
    application_type: "web",
    token_endpoint_auth_method: "private_key_jwt",
    token_endpoint_auth_signing_alg: "ES256",
    dpop_bound_access_tokens: true,
    jwks: { keys: [key.publicJwk!] },
  } as OAuthClientMetadataInput;
}

/** Workers can't be told to fail on a redirect, so they are told not to follow it, and it fails here. */
const strictFetch: typeof fetch = async (input, init) => {
  const request = new Request(input, { ...init, redirect: "manual" });
  const response = await fetch(request, { signal: init?.signal ?? AbortSignal.timeout(TIMEOUT_MS) });
  if (response.status >= 300 && response.status < 400) throw new TypeError("Unexpected redirect");
  return response;
};

type Stores = {
  state?: { get(): InternalStateData | undefined; set(key: string, data: InternalStateData): void };
  session?: { get(): Promise<Session | undefined>; set(session: Session | null): Promise<void> };
};

async function buildClient(client: ClientConfig, stores: Stores): Promise<OAuthClient> {
  const { state, session } = stores;
  const key = await signingKeyOf(client);
  return new OAuthClient({
    responseMode: "query",
    clientMetadata: await clientMetadata(client),
    keyset: key ? [key] : undefined,
    // Workers have no DNS lookups of their own, so this one goes over HTTPS.
    handleResolver: new AtprotoDohHandleResolver({
      dohEndpoint: "https://cloudflare-dns.com/dns-query",
      fetch: strictFetch,
      safeFetch: strictFetch,
    }),
    fetch: strictFetch,
    safeFetch: strictFetch,
    runtimeImplementation: {
      createKey: (algs) => JoseKey.generate(algs),
      getRandomValues: (length) => crypto.getRandomValues(new Uint8Array(length)),
      digest: async (data, { name }) =>
        new Uint8Array(await crypto.subtle.digest(name.replace("sha", "SHA-"), data)),
      // `atproto_accounts.lease_until` already keeps it to one at a time.
      requestLock: async (_name, run) => run(),
    },
    stateStore: {
      get: () => state?.get(),
      set: (key, data) => state?.set(key, data),
      del: () => {},
    },
    sessionStore: {
      get: async () => session?.get(),
      set: async (_did, value) => session?.set(value),
      del: async () => session?.set(null),
    },
  });
}

// ---- Keeping things: keys go in as JWKs, and only ever encrypted ---------------

type Packed<T> = Omit<T, "dpopKey"> & { dpopJwk: unknown };

function pack<T extends { dpopKey: Session["dpopKey"] }>({ dpopKey, ...rest }: T): string {
  return JSON.stringify({ ...rest, dpopJwk: dpopKey.privateJwk });
}

async function unpack<T extends { dpopKey: Session["dpopKey"] }>(text: string): Promise<T> {
  const { dpopJwk, ...rest } = JSON.parse(text) as Packed<T>;
  return { ...rest, dpopKey: await JoseKey.fromJWK(dpopJwk as never) } as unknown as T;
}

// ---- Signing in ----------------------------------------------------------------

/**
 * Where to send the person, and what has to be kept until they come back. Without a handle
 * that is Bluesky's own host. Accounts hosted elsewhere need it, to find where they sign in.
 */
export async function beginOwnAccount(
  config: AtprotoConfig & { client: ClientConfig },
  rawHandle: string,
): Promise<{ state: string; sealedState: string; url: string }> {
  const handle = rawHandle.trim().replace(/^@/, "").toLowerCase();
  const unknown = () => new ApiError("handle_not_found", "No account has that handle. Check the spelling.");
  const wellFormed = /^(?=.{3,253}$)([a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]([a-z0-9-]{0,61}[a-z0-9])?$/;
  // Accounts Jamful runs aren't anyone's own: nobody has their password.
  const ours = config.pds && handle.endsWith(`.${config.pds.handleDomain}`);
  if (handle && (!wellFormed.test(handle) || ours)) throw unknown();
  let kept: { key: string; data: InternalStateData } | undefined;
  const client = await buildClient(config.client, {
    state: { get: () => undefined, set: (key, data) => void (kept = { key, data }) },
  });
  if (handle) {
    await client.identityResolver.resolve(handle).catch(() => {
      throw unknown();
    });
  }
  const account = handle || BLUESKY_HOST;
  let url: URL;
  try {
    url = await client.authorize(account).catch((error: unknown) => {
      // A host without private storage. Curated games and follows still work there.
      if (error instanceof OAuthResponseError && error.error === "invalid_scope") {
        return client.authorize(account, { scope: PUBLIC_SCOPE });
      }
      throw error;
    });
  } catch (error) {
    logWorkerError("own account sign-in failed to start", error);
    throw new ApiError("sign_in_failed", "Couldn't reach that account's host. Try again.");
  }
  if (!kept) throw new Error("no sign-in state");
  return {
    state: kept.key,
    sealedState: await seal(config.accountKey, kept.key, pack(kept.data)),
    url: url.href,
  };
}

export type OwnAccount = { did: string; handle: string | null; session: string };

/** Checks the answer and trades it for lasting access. `session` is not encrypted yet. */
export async function finishOwnAccount(
  config: AtprotoConfig & { client: ClientConfig },
  state: string,
  sealedState: string,
  params: URLSearchParams,
): Promise<OwnAccount> {
  const data = await unpack<InternalStateData>(await open(config.accountKey, state, sealedState));
  let kept: Session | null = null;
  const client = await buildClient(config.client, {
    state: { get: () => data, set: () => {} },
    session: { get: async () => undefined, set: async (session) => void (kept = session) },
  });
  const { session } = await client.callback(params);
  if (!kept) throw new Error("no session");
  // Only a handle that points back at the account counts. Without one the DID is shown.
  const { handle } = await client.identityResolver.resolve(session.did);
  return { did: session.did, handle: handle === "handle.invalid" ? null : handle, session: pack(kept as Session) };
}

// ---- Using it --------------------------------------------------------------------

export type OwnSession = {
  fetch: (path: string, init: RequestInit) => Promise<Response>;
  /** Whether the person's host has private storage and lets Jamful use it. */
  hasPrivate: boolean;
  /** Ends Jamful's access. */
  revoke: () => Promise<void>;
};

/**
 * `store` hands over the encrypted session and takes the renewed one, or null
 * once the person or their host has ended it.
 */
export async function openOwnSession(
  config: AtprotoConfig & { client: ClientConfig },
  userId: string,
  did: string,
  sealed: string,
  store: (sealed: string | null) => Promise<void>,
): Promise<OwnSession> {
  let current: Session | undefined = await unpack<Session>(await open(config.accountKey, userId, sealed));
  const client = await buildClient(config.client, {
    session: {
      get: async () => current,
      set: async (session) => {
        current = session ?? undefined;
        await store(session && (await seal(config.accountKey, userId, pack(session))));
      },
    },
  });
  const session = await client.restore(did);
  return {
    fetch: (path, init) => session.fetchHandler(path as `/${string}`, init),
    hasPrivate: /(^| )space[:?]/.test(current?.tokenSet.scope ?? ""),
    revoke: () => client.revoke(did),
  };
}
