import { OAUTH_PROVIDERS, type OAuthProvider } from "@jamful/shared";
import { wake } from "../atproto/changes";
import { CLIENT_METADATA_PATH, clientMetadata } from "../atproto/client";
import { atprotoConfig, loopbackApiUrl } from "../atproto/config";
import { disconnectOwnAccount } from "../atproto/own";
import { deleteAccountsSoon, syncSoon } from "../atproto/sync";
import { ApiError, clientIp, json, optionalString, readJsonObject, requireString } from "../http";
import { claimOAuth, finishOAuth, startOAuth } from "../oauth";
import { enforceRateLimit } from "../rate-limit";
import type { Router } from "../router";
import { optionalUser, requireUser, sessionResponse } from "../session";
import { toMe, touchLogin, type UserRow } from "../users";

function providerOf(value: unknown): OAuthProvider {
  const provider = OAUTH_PROVIDERS.find((known) => known === value);
  if (!provider) throw new ApiError("invalid_request", "Unknown provider.");
  return provider;
}

/** The signed-in user, or null when no token was sent. A token that no longer works is an error. */
async function callerOf(request: Request, env: Env): Promise<UserRow | null> {
  const caller = await optionalUser(request, env);
  if (!caller && request.headers.has("Authorization")) throw new ApiError("unauthorized");
  return caller;
}

export function registerOAuthRoutes(router: Router): void {
  router.post("/v2/auth/oauth/start", async ({ request, env, url }) => {
    await enforceRateLimit(env, request, "oauthPerIp", clientIp(request));
    const body = await readJsonObject(request);
    const claimChallenge = requireString(body, "claim_challenge", 64);
    if (!/^[A-Za-z0-9_-]{43}$/.test(claimChallenge)) {
      throw new ApiError("invalid_request", "claim_challenge must be a base64url SHA-256.");
    }
    const caller = await callerOf(request, env);
    const provider = providerOf(body.provider);
    if (caller && provider !== "bluesky") {
      throw new ApiError("invalid_request", "Only Bluesky can be added to an account.");
    }
    const origin = (provider === "google" && loopbackApiUrl(env)) || url.origin;
    return json(
      await startOAuth(env, origin, {
        provider,
        claimChallenge,
        linkUserId: caller?.id ?? null,
        handle: optionalString(body, "handle") ?? "",
      }),
    );
  });

  // Read by other AT Protocol servers, to know who is asking.
  router.get(CLIENT_METADATA_PATH, async ({ env }) => {
    const client = atprotoConfig(env)?.client;
    if (!client) throw new ApiError("not_found");
    return json(await clientMetadata(client), 200, { "Cache-Control": "public, max-age=300" });
  });

  // Opened by the browser itself, on the way back from the provider.
  router.get("/v2/auth/oauth/:provider/callback", async ({ env, params, url }) => {
    return new Response(null, {
      status: 302,
      headers: {
        Location: await finishOAuth(env, providerOf(params.provider), url.searchParams),
        "Cache-Control": "no-store",
        "Referrer-Policy": "no-referrer",
      },
    });
  });

  router.post("/v2/auth/oauth/claim", async (c) => {
    const { request, env } = c;
    await enforceRateLimit(env, request, "oauthPerIp", clientIp(request));
    const body = await readJsonObject(request);
    const user = await claimOAuth(
      env,
      {
        flow: requireString(body, "flow", 64),
        code: requireString(body, "code", 64),
        claimVerifier: requireString(body, "claim_verifier", 128),
      },
      await callerOf(request, env),
    );
    await touchLogin(env.JAMFUL_D1, user.id);
    await wake(env.JAMFUL_D1, user.id).run();
    // Connecting an account of their own leaves the one Jamful ran for them to delete.
    if (user.atproto_did) {
      deleteAccountsSoon(c);
      syncSoon(c, user.id);
    }
    return json(await sessionResponse(env, user));
  });

  router.delete("/v2/me/bluesky", async (c) => {
    const user = await disconnectOwnAccount(c.env.JAMFUL_D1, await requireUser(c.request, c.env));
    deleteAccountsSoon(c);
    syncSoon(c, user.id);
    return json(toMe(user));
  });
}
