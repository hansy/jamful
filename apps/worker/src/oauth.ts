import { OAUTH_DONE_PATH, OAUTH_FLOW_TTL_MS, type OAuthProvider } from "@jamful/shared";
import { beginOwnAccount, finishOwnAccount } from "./atproto/client";
import { atprotoConfig, type AtprotoConfig, type ClientConfig } from "./atproto/config";
import { open, seal } from "./atproto/crypto";
import { resolveOwnAccount } from "./atproto/own";
import { buildXAuthorizationUrl, exchangeXAuthorizationCode, fetchXMe, type XUser } from "./auth-x";
import { fromBase64url, toBase64url } from "./bytes";
import { isUniqueViolation } from "./db";
import { normalizeEmail } from "./email";
import { ApiError, optionalVar, requireVar } from "./http";
import { logWorkerError } from "./public-errors";
import { createUser, getUserByEmail, getUserByGoogleId, getUserById, isAnonymous, type UserRow } from "./users";
import { resolveXUser } from "./x-account";

/** Signing in with Google, X or Bluesky in an ordinary tab. The steps are in packages/shared/src/social.ts. */

const GOOGLE_AUTHORIZE_URL = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_URL = "https://oauth2.googleapis.com/token";

type Identity =
  | { provider: "x"; user: XUser }
  /** `session` is encrypted, for this flow alone. */
  | { provider: "bluesky"; did: string; handle: string | null; session: string }
  | {
      provider: "google";
      id: string;
      /** The address, only when Google itself vouches for who owns it. */
      email: string | null;
      /** Any other address, only to notice that an account already uses it. */
      unproven_email: string | null;
    };

type Flow = {
  id: string;
  provider: OAuthProvider;
  redirect_uri: string;
  code_verifier: string | null;
  atproto_state: string | null;
  claim_challenge: string;
  link_user_id: string | null;
  code_hash: string | null;
  identity: string | null;
};

function randomToken(): string {
  return toBase64url(crypto.getRandomValues(new Uint8Array(32)));
}

async function sha256(text: string): Promise<string> {
  return toBase64url(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text))));
}

function ownAccounts(env: Env): AtprotoConfig & { client: ClientConfig } {
  const config = atprotoConfig(env);
  if (config?.client) return { ...config, client: config.client };
  requireVar(env, "ATPROTO_CLIENT_KEY");
  throw new ApiError("misconfigured");
}

export async function startOAuth(
  env: Env,
  apiOrigin: string,
  input: { provider: OAuthProvider; claimChallenge: string; linkUserId: string | null; handle: string },
): Promise<{ flow: string; authorization_url: string }> {
  if (input.provider === "bluesky") {
    const begun = await beginOwnAccount(ownAccounts(env), input.handle);
    await keepFlow(env, { ...input, flow: begun.state, redirectUri: "", codeVerifier: null, atprotoState: begun.sealedState });
    return { flow: begun.state, authorization_url: begun.url };
  }
  const clientId = requireVar(env, input.provider === "google" ? "GOOGLE_CLIENT_ID" : "X_CLIENT_ID");
  const flow = randomToken();
  const codeVerifier = randomToken();
  const redirectUri = `${apiOrigin}/auth/oauth/${input.provider}/callback`;
  await keepFlow(env, { ...input, flow, redirectUri, codeVerifier, atprotoState: null });
  const codeChallenge = await sha256(codeVerifier);
  if (input.provider === "x") {
    return { flow, authorization_url: buildXAuthorizationUrl({ clientId, redirectUri, state: flow, codeChallenge }) };
  }
  const url = new URL(GOOGLE_AUTHORIZE_URL);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    // The address, so that Google and email codes lead to the same account.
    scope: "openid email",
    state: flow,
    nonce: flow,
    code_challenge: codeChallenge,
    code_challenge_method: "S256",
    prompt: "select_account",
  }).toString();
  return { flow, authorization_url: url.href };
}

async function keepFlow(
  env: Env,
  flow: {
    flow: string;
    provider: OAuthProvider;
    redirectUri: string;
    codeVerifier: string | null;
    atprotoState: string | null;
    claimChallenge: string;
    linkUserId: string | null;
  },
): Promise<void> {
  const now = Date.now();
  await env.JAMFUL_D1.batch([
    env.JAMFUL_D1.prepare(`DELETE FROM oauth_flows WHERE expires_at < ?`).bind(now),
    env.JAMFUL_D1.prepare(
      `INSERT INTO oauth_flows
        (id, provider, redirect_uri, code_verifier, atproto_state, claim_challenge, link_user_id, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
    ).bind(
      flow.flow,
      flow.provider,
      flow.redirectUri,
      flow.codeVerifier,
      flow.atprotoState,
      flow.claimChallenge,
      flow.linkUserId,
      now + OAUTH_FLOW_TTL_MS,
    ),
  ]);
}

/** Where to send the tab once the provider is done with it. */
export async function finishOAuth(env: Env, provider: OAuthProvider, params: URLSearchParams): Promise<string> {
  const done = (fragment: Record<string, string>) =>
    `${optionalVar(env, "SITE_URL") ?? "https://jamful.social"}${OAUTH_DONE_PATH}#${new URLSearchParams(fragment)}`;
  const db = env.JAMFUL_D1;
  const state = params.get("state") ?? "";
  // A second visit to the same address finds `identity` set, so a code is only ever tried once.
  const flow = await db
    .prepare(
      `UPDATE oauth_flows SET identity = '' WHERE id = ? AND provider = ? AND identity IS NULL AND expires_at > ?
      RETURNING *`,
    )
    .bind(state, provider, Date.now())
    .first<Flow>();
  if (!flow) return done({ error: "failed" });

  const authorizationCode = params.get("code");
  if (!authorizationCode || params.has("error")) {
    await db.prepare(`DELETE FROM oauth_flows WHERE id = ?`).bind(flow.id).run();
    return done({ error: params.get("error") === "access_denied" ? "cancelled" : "failed" });
  }
  try {
    const identity = provider === "google"
      ? await googleIdentity(env, flow, authorizationCode)
      : provider === "x"
        ? await xIdentity(env, flow, authorizationCode)
        : await blueskyIdentity(env, flow, params);
    const code = randomToken();
    await db
      .prepare(`UPDATE oauth_flows SET identity = ?, code_hash = ? WHERE id = ?`)
      .bind(JSON.stringify(identity), await sha256(code), flow.id)
      .run();
    return done({ flow: flow.id, code });
  } catch (error) {
    logWorkerError("oauth sign-in failed", error, { provider });
    await db.prepare(`DELETE FROM oauth_flows WHERE id = ?`).bind(flow.id).run();
    return done({ error: "failed" });
  }
}

async function blueskyIdentity(env: Env, flow: Flow, params: URLSearchParams): Promise<Identity> {
  const config = ownAccounts(env);
  const { did, handle, session } = await finishOwnAccount(config, flow.id, flow.atproto_state!, params);
  return { provider: "bluesky", did, handle, session: await seal(config.accountKey, flow.id, session) };
}

async function xIdentity(env: Env, flow: Flow, code: string): Promise<Identity> {
  const tokens = await exchangeXAuthorizationCode(requireVar(env, "X_CLIENT_ID"), optionalVar(env, "X_CLIENT_SECRET"), {
    code,
    codeVerifier: flow.code_verifier!,
    redirectUri: flow.redirect_uri,
  });
  const { user } = await fetchXMe(tokens.access_token);
  return { provider: "x", user };
}

/** Google's tokens are read once and dropped. */
async function googleIdentity(env: Env, flow: Flow, code: string): Promise<Identity> {
  const clientId = requireVar(env, "GOOGLE_CLIENT_ID");
  const response = await fetch(GOOGLE_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: clientId,
      client_secret: requireVar(env, "GOOGLE_CLIENT_SECRET"),
      redirect_uri: flow.redirect_uri,
      code_verifier: flow.code_verifier!,
    }),
  });
  const { id_token } = (await response.json()) as { id_token?: string };
  if (!response.ok || !id_token) throw new Error(`google token exchange: ${response.status}`);
  // Straight from Google over TLS, so the signature needs no check. The rest does.
  const claims = JSON.parse(
    new TextDecoder().decode(fromBase64url(id_token.split(".")[1]!)),
  ) as Record<string, unknown>;
  const issuers = ["https://accounts.google.com", "accounts.google.com"];
  if (
    !issuers.includes(String(claims.iss)) ||
    claims.aud !== clientId ||
    claims.nonce !== flow.id ||
    typeof claims.sub !== "string" ||
    !claims.sub ||
    typeof claims.exp !== "number" ||
    claims.exp * 1000 < Date.now()
  ) {
    throw new Error("google id token rejected");
  }
  const identity: Identity = { provider: "google", id: claims.sub, email: null, unproven_email: null };
  if (typeof claims.email === "string" && claims.email_verified === true) {
    const email = normalizeEmail(claims.email);
    // Google runs these mailboxes. For any other address it only checked once,
    // maybe years ago, so the address may belong to someone else by now.
    const google = email.endsWith("@gmail.com") || typeof claims.hd === "string";
    identity[google ? "email" : "unproven_email"] = email;
  }
  return identity;
}

/** Ends the flow and returns the account it leads to. */
export async function claimOAuth(
  env: Env,
  input: { flow: string; code: string; claimVerifier: string },
  caller: UserRow | null,
): Promise<UserRow> {
  const db = env.JAMFUL_D1;
  const flow = await db
    .prepare(
      `DELETE FROM oauth_flows WHERE id = ? AND code_hash = ? AND claim_challenge = ? AND expires_at > ?
      RETURNING *`,
    )
    .bind(input.flow, await sha256(input.code), await sha256(input.claimVerifier), Date.now())
    .first<Flow>();
  const anonymous = caller && isAnonymous(caller) ? caller : null;
  // An anonymous account may have been made since this began. `claim_verifier` shows it is the same browser.
  const theirs = flow && (flow.link_user_id === (caller?.id ?? null) || (anonymous && !flow.link_user_id));
  // They signed up some other way since. Only Bluesky can be added after that.
  const late = caller && !anonymous && flow?.provider !== "bluesky";
  if (!flow?.identity || !theirs || late) {
    throw new ApiError("sign_in_failed", "That sign-in didn't work. Try again.");
  }
  const identity = JSON.parse(flow.identity) as Identity;
  if (identity.provider === "x") return resolveXUser(db, identity.user, anonymous);
  if (identity.provider === "google") return resolveGoogleUser(db, identity, anonymous);
  const { accountKey } = ownAccounts(env);
  const session = await open(accountKey, flow.id, identity.session);
  return resolveOwnAccount(db, { ...identity, session }, caller, (userId, text) => seal(accountKey, userId, text));
}

/**
 * 1. Google already connected to an account: that account.
 * 2. Else, an account has the same Google-run email address: connect it to that one.
 * 3. Else: a new account, which `anonymous` becomes.
 */
async function resolveGoogleUser(
  db: D1Database,
  identity: Extract<Identity, { provider: "google" }>,
  anonymous: UserRow | null,
): Promise<UserRow> {
  const linked = await getUserByGoogleId(db, identity.id);
  if (linked) return linked;
  const owner = identity.email ? await getUserByEmail(db, identity.email) : null;
  if (owner) {
    // An account keeps the Google account it has.
    if (owner.google_user_id) {
      throw new ApiError("google_account_in_use", "That email's Jamful account is connected to another Google account.");
    }
    try {
      await db
        .prepare(`UPDATE users SET google_user_id = ?, updated_at = ? WHERE id = ? AND google_user_id IS NULL`)
        .bind(identity.id, Date.now(), owner.id)
        .run();
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      throw new ApiError("google_account_in_use", "That Google account is already used by another Jamful account.");
    }
    const updated = await getUserById(db, owner.id);
    if (!updated) throw new ApiError("unauthorized");
    return updated;
  }
  if (identity.unproven_email && (await getUserByEmail(db, identity.unproven_email))) {
    throw new ApiError("email_in_use", "An account already uses that email. Sign in with an email code.");
  }
  try {
    return await createUser(db, { googleUserId: identity.id, email: identity.email ?? undefined }, { anonymous });
  } catch (error) {
    // Lost a race with the same person signing in twice at once.
    const winner = await getUserByGoogleId(db, identity.id);
    if (winner) return winner;
    throw error;
  }
}
