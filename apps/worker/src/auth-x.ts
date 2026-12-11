/**
 * X OAuth 2.0 authorization code + PKCE (user context).
 * @see https://docs.x.com/fundamentals/authentication/oauth-2-0/authorization-code
 */

export const X_AUTHORIZE_URL = "https://x.com/i/oauth2/authorize";
export const X_TOKEN_URL = "https://api.x.com/2/oauth2/token";
/** X API v2 base (OAuth and REST use `api.x.com`). */
export const X_API_BASES = ["https://api.x.com/2"] as const;

/**
 * Minimal scopes: `GET /2/users/me` requires both `tweet.read` and `users.read`.
 * No `follows.read` (no graph import) and no `offline.access` (no refresh tokens).
 * @see https://docs.x.com/x-api/users/user-lookup-me (operation security)
 */
export const X_SCOPES = ["users.read", "tweet.read"].join(" ");

const X_API_HEADERS = {
  /** X recommends identifying the client; some 403s occur without a UA. */
  "User-Agent": "JamfulWorker/1.0",
} as const;

async function requestXToken(
  clientId: string,
  clientSecret: string | undefined,
  body: URLSearchParams,
): Promise<{ access_token: string }> {
  const headers: Record<string, string> = {
    "Content-Type": "application/x-www-form-urlencoded",
  };
  const secret = clientSecret?.trim();
  if (secret) {
    headers.Authorization = `Basic ${btoa(`${clientId}:${secret}`)}`;
  }
  const res = await fetch(X_TOKEN_URL, {
    method: "POST",
    headers,
    body,
  });
  const text = await res.text();
  if (!res.ok) {
    throw new Error(text || String(res.status));
  }
  // Only the short-lived access token is read. Refresh tokens are never requested or kept.
  const json = JSON.parse(text) as { access_token?: string };
  if (!json.access_token) {
    throw new Error("missing access_token");
  }
  return { access_token: json.access_token };
}

/**
 * Redirect hosts produced by `identity.getRedirectURL()`:
 * - Chromium (Chrome, Edge): `https://<extension id>.chromiumapp.org/`. Extension ids are
 *   32 characters in `a-p`.
 * - Firefox: `https://<sha1(extension id) as 40 hex chars>.extensions.allizom.org/`.
 *   The host is built in toolkit/components/extensions/child/ext-identity.js from the
 *   `extensions.webextensions.identity.redirectDomain` pref (`extensions.allizom.org`).
 *   See https://developer.mozilla.org/en-US/docs/Mozilla/Add-ons/WebExtensions/API/identity#getting_the_redirect_url
 * Firefox's optional loopback form (`http://127.0.0.1/mozoauth2/...`) is not accepted.
 */
const EXTENSION_REDIRECT_HOSTS = [
  /^[a-p]{32}\.chromiumapp\.org$/,
  /^[0-9a-f]{40}\.extensions\.allizom\.org$/,
] as const;

/**
 * True only for an https extension redirect URL on one of the hosts above, with no
 * credentials, no explicit port, no query and no fragment. Any path is allowed
 * (`getRedirectURL(path)`), since the host itself can only be served to the extension.
 */
export function isAllowedExtensionRedirectUri(redirectUri: string): boolean {
  if (typeof redirectUri !== "string" || redirectUri.length > 1024) return false;
  let u: URL;
  try {
    u = new URL(redirectUri);
  } catch {
    return false;
  }
  if (u.protocol !== "https:") return false;
  if (u.username || u.password || u.port) return false;
  if (u.search || u.hash || redirectUri.includes("#") || redirectUri.includes("?")) return false;
  // Reject backslashes and other characters the URL parser would silently normalize.
  if (/[\\\s]/.test(redirectUri)) return false;
  return EXTENSION_REDIRECT_HOSTS.some((pattern) => pattern.test(u.hostname));
}

export function buildXAuthorizationUrl(opts: {
  clientId: string;
  redirectUri: string;
  state: string;
  codeChallenge: string;
}): string {
  const u = new URL(X_AUTHORIZE_URL);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", opts.clientId);
  u.searchParams.set("redirect_uri", opts.redirectUri);
  u.searchParams.set("scope", X_SCOPES);
  u.searchParams.set("state", opts.state);
  u.searchParams.set("code_challenge", opts.codeChallenge);
  u.searchParams.set("code_challenge_method", "S256");
  return u.href;
}

/**
 * Exchange auth code for tokens.
 * - **Confidential client** (Web App in portal): set `clientSecret` — uses `Authorization: Basic`.
 * - **Public client** (Native App — no secret in portal): pass empty `clientSecret` — PKCE only (required for some app types).
 */
export async function exchangeXAuthorizationCode(
  clientId: string,
  clientSecret: string | undefined,
  input: { code: string; codeVerifier: string; redirectUri: string },
): Promise<{ access_token: string }> {
  const body = new URLSearchParams({
    grant_type: "authorization_code",
    code: input.code,
    redirect_uri: input.redirectUri,
    code_verifier: input.codeVerifier,
    client_id: clientId,
  });
  return requestXToken(clientId, clientSecret, body);
}


export type XUser = {
  id: string;
  name: string;
  username: string;
  profile_image_url?: string;
};

export async function fetchXMe(
  accessToken: string,
): Promise<{ user: XUser; xApiBase: string }> {
  let lastBody = "";
  for (const base of X_API_BASES) {
    const uFields = new URL(`${base}/users/me`);
    uFields.searchParams.set("user.fields", "name,username,profile_image_url");

    const res = await fetch(uFields.href, {
      headers: {
        Authorization: `Bearer ${accessToken}`,
        ...X_API_HEADERS,
      },
    });
    const text = await res.text();

    if (res.ok) {
      const json = JSON.parse(text) as {
        data?: {
          id: string;
          name: string;
          username: string;
          profile_image_url?: string;
        };
      };
      const d = json.data;
      if (!d?.id) throw new Error(text);
      return {
        xApiBase: base,
        user: {
          id: d.id,
          name: d.name,
          username: d.username,
          profile_image_url: d.profile_image_url,
        },
      };
    }
    lastBody = text;
    if (res.status !== 403) break;
  }
  throw new Error(lastBody || "unknown");
}

