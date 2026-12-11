import type { ApiErrorResponse, InvitePreviewResponse } from "@jamful/shared";

import { API_BASE_URL } from "#/lib/site-config";

export type InvitePreviewResult =
  | { status: "ok"; preview: InvitePreviewResponse }
  /** Unknown, reset, or expired code. */
  | { status: "not_found" }
  | { status: "rate_limited" }
  /** Network failure, CORS failure, 5xx, or an unexpected body. */
  | { status: "error" };

/** Invite codes are base62; allow `-` and `_` too so we never reject a valid future format. */
const PLAUSIBLE_CODE = /^[A-Za-z0-9_-]{1,128}$/;

export function isPlausibleInviteCode(code: string): boolean {
  return PLAUSIBLE_CODE.test(code);
}

function isInvitePreview(value: unknown): value is InvitePreviewResponse {
  if (!value || typeof value !== "object") return false;
  const inviter = (value as { inviter?: unknown }).inviter;
  if (!inviter || typeof inviter !== "object") return false;
  const { username, avatar_url } = inviter as Record<string, unknown>;
  return (
    typeof username === "string" &&
    username.length > 0 &&
    (avatar_url === null || typeof avatar_url === "string")
  );
}

function readErrorCode(value: unknown): ApiErrorResponse["error"] | undefined {
  if (!value || typeof value !== "object") return undefined;
  const error = (value as { error?: unknown }).error;
  return typeof error === "string" ? (error as ApiErrorResponse["error"]) : undefined;
}

/**
 * `GET /v2/invites/:code`. Never throws. Sends no cookies and no referrer, so
 * the only party that sees the code is the Jamful API.
 */
export async function fetchInvitePreview(
  code: string,
  options: { signal?: AbortSignal; baseUrl?: string } = {},
): Promise<InvitePreviewResult> {
  if (!isPlausibleInviteCode(code)) return { status: "not_found" };

  const baseUrl = options.baseUrl ?? API_BASE_URL;
  let response: Response;
  try {
    response = await fetch(`${baseUrl}/v2/invites/${encodeURIComponent(code)}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      credentials: "omit",
      cache: "no-store",
      referrerPolicy: "no-referrer",
      signal: options.signal,
    });
  } catch {
    return { status: "error" };
  }

  let body: unknown = null;
  try {
    body = await response.json();
  } catch {
    body = null;
  }

  if (response.ok) {
    return isInvitePreview(body) ? { status: "ok", preview: body } : { status: "error" };
  }

  const errorCode = readErrorCode(body);
  if (
    response.status === 404 ||
    errorCode === "invite_not_found" ||
    errorCode === "not_found" ||
    errorCode === "invalid_request"
  ) {
    return { status: "not_found" };
  }
  if (response.status === 429 || errorCode === "rate_limited") {
    return { status: "rate_limited" };
  }
  return { status: "error" };
}
