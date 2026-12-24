import { JamfulApiError } from "@jamful/extension-api";

const INTERNAL_MESSAGE_PATTERN =
  /\b(JWT_SECRET|X_CLIENT_ID|X_CLIENT_SECRET|EMAIL_HASH_KEY|code_challenge|code_verifier|redirect_uri|chromiumapp\.org|AES-GCM|base64|stack|TypeError|undefined)\b|^API \d+:|^\{.*\}$/i;

/**
 * Error raised by `lib/client.ts` when a background call fails. `code` is an
 * `ApiErrorCode` or a `BackgroundErrorCode` (lib/messages.ts); `message` is
 * already safe to show.
 */
export class JamfulClientError extends Error {
  readonly code: string;
  readonly status: number | undefined;
  constructor(code: string, message: string, status?: number) {
    super(message);
    this.name = "JamfulClientError";
    this.code = code;
    this.status = status;
  }
}

/** Friendly copy for known error codes. Unknown codes fall back to the caller's message. */
const CODE_MESSAGES: Record<string, string> = {
  // ApiErrorCode
  unauthorized: "Your session ended. Sign in again.",
  verification_required: "Confirm your email first.",
  invalid_request: "Something about that request wasn't right. Try again.",
  not_found: "That couldn't be found.",
  rate_limited: "Too many attempts. Wait a moment and try again.",
  misconfigured: "Jamful is having trouble on its end. Try again later.",
  internal_error: "Jamful is having trouble on its end. Try again later.",
  username_invalid: "Usernames are 3–20 characters: lowercase letters, numbers and underscores.",
  username_reserved: "That username is reserved.",
  username_taken: "That username is taken.",
  username_change_too_soon: "You changed your username recently. Try again later.",
  user_not_found: "No one has that username. Check the spelling.",
  already_friends: "You're already friends.",
  cannot_add_self: "That's you!",
  too_many_pending_requests: "You have too many pending requests. Wait for some to be answered.",
  invite_not_found: "This invite link is invalid or has expired.",
  email_invalid: "That email address doesn't look right.",
  code_invalid: "That code isn't right. Check it and try again.",
  // code_expired: see codeExpiredMessage (the server uses it for two different reasons).
  // BackgroundErrorCode
  no_account: "Sign up first.",
  like_not_found: "That game is no longer on your shelf.",
  consent_required: "Allow Jamful to send data to its server to use friends and feedback.",
  not_configured: "Jamful isn't configured correctly in this build.",
  network_error: "Jamful couldn't reach the server. Check your connection and try again.",
  timeout: "Jamful timed out. Try again.",
  not_likeable: "This page can't be liked.",
  import_invalid: "That file isn't a Jamful likes export.",
  auth_failed: "Jamful couldn't finish signing you in. Try again.",
  email_flow_missing: "Start again by entering your email.",
};

/**
 * The server sends `code_expired` both when the code timed out and after too many wrong tries
 * (apps/worker/src/email.ts). `messageForErrorCode` leaves it unmapped so the background passes the
 * server's message through, and this picks the matching copy, or neutral copy if it can't tell.
 */
function codeExpiredMessage(serverMessage: string | null | undefined): string {
  if (serverMessage && /too many/i.test(serverMessage)) return "Too many wrong tries. Send a new code.";
  if (serverMessage && /expired/i.test(serverMessage)) return "That code has expired. Send a new one.";
  return "That code is no longer valid. Send a new one.";
}

/** Friendly message for an error code, or null if the code is unknown. */
export function messageForErrorCode(code: string | null | undefined): string | null {
  return (code && CODE_MESSAGES[code]) || null;
}

export function sanitizeServerMessage(message: string | null | undefined, fallback: string): string | null {
  const trimmed = message?.trim();
  if (!trimmed) return null;
  if (INTERNAL_MESSAGE_PATTERN.test(trimmed)) {
    return fallback;
  }
  return trimmed;
}

/** Turn any thrown value into a short, safe message for the UI. */
export function userFriendlyError(error: unknown, fallback: string): string {
  if ((error instanceof JamfulClientError || error instanceof JamfulApiError) && error.code === "code_expired") {
    return codeExpiredMessage(error.message);
  }
  if (error instanceof JamfulClientError) {
    return messageForErrorCode(error.code) ?? sanitizeServerMessage(error.message, fallback) ?? fallback;
  }
  if (error instanceof JamfulApiError) {
    return messageForErrorCode(error.code) ?? sanitizeServerMessage(error.message, fallback) ?? fallback;
  }
  if (error instanceof DOMException && (error.name === "AbortError" || error.name === "TimeoutError")) {
    return CODE_MESSAGES.timeout!;
  }
  if (error instanceof TypeError) {
    return CODE_MESSAGES.network_error!;
  }
  return fallback;
}

/** Error code for any thrown value (`ApiErrorCode`, `BackgroundErrorCode`, or `unknown_error`). */
export function errorCodeOf(error: unknown): string {
  if (error instanceof JamfulClientError) return error.code;
  if (error instanceof JamfulApiError) return error.code ?? (error.status === 401 ? "unauthorized" : "unknown_error");
  if (error instanceof DOMException && (error.name === "AbortError" || error.name === "TimeoutError")) return "timeout";
  if (error instanceof TypeError) return "network_error";
  return "unknown_error";
}

export function userFriendlyConfigError(raw: string | null): string | null {
  if (!raw) return null;
  return "Jamful isn't configured correctly in this build. Check the extension setup and try again.";
}
