import { OAUTH_PROVIDERS, type OAuthProvider } from "@jamful/shared";
import { wake } from "../atproto/changes";
import { ApiError, clientIp, json, readJsonObject, requireString } from "../http";
import { claimOAuth, finishOAuth, startOAuth } from "../oauth";
import { enforceRateLimit } from "../rate-limit";
import type { Router } from "../router";
import { optionalUser, sessionResponse } from "../session";
import { touchLogin, type UserRow } from "../users";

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
    return json(
      await startOAuth(env, url.origin, {
        provider: providerOf(body.provider),
        claimChallenge,
        linkUserId: caller?.id ?? null,
      }),
    );
  });

  // Opened by the browser itself, on the way back from Google or X.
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

  router.post("/v2/auth/oauth/claim", async ({ request, env }) => {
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
    return json(await sessionResponse(env, user));
  });
}
