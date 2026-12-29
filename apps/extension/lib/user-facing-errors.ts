import { JamfulApiError } from "@jamful/extension-api";

const INTERNAL_MESSAGE_PATTERN =
  /\b(JWT_SECRET|X_CLIENT_ID|X_CLIENT_SECRET|code_challenge|code_verifier|redirect_uri|chromiumapp\.org|AES-GCM|base64|stack|TypeError|undefined)\b|^API \d+:|^\{.*\}$/i;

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

/** Friendly copy for known error codes: what went wrong and what to do, never how Jamful works. Unknown codes fall back to the caller's message. */
const CODE_MESSAGES: Record<string, string> = {
  // ApiErrorCode
  unauthorized: "You're signed out. Sign in again.",
  invalid_request: "Something went wrong. Try again.",
  not_found: "Not found.",
  rate_limited: "Too many tries. Try again later.",
  misconfigured: "Jamful isn't working. Try again later.",
  internal_error: "Jamful isn't working. Try again later.",
  username_invalid: "Use 3–18 letters, numbers or hyphens.",
  username_reserved: "Username taken.",
  username_taken: "Username taken.",
  username_change_too_soon: "Too soon to change your username.",
  user_not_found: "No one by that name.",
  cannot_add_self: "That's your own code.",
  friend_code_not_found: "That code doesn't work.",
  email_invalid: "Check the email address.",
  email_in_use: "Email already in use. Sign in with a code.",
  google_account_in_use: "Google account already in use.",
  x_account_in_use: "X account already in use.",
  bluesky_account_in_use: "Bluesky account already in use.",
  handle_not_found: "No account with that handle.",
  only_sign_in: "Can't disconnect your only sign-in.",
  sign_in_failed: "Couldn't sign in. Try again.",
  library_full: "Your private list is full.",
  cannot_follow_self: "That's you.",
  too_many_follows: "You can't follow more people.",
  squad_full: "The squad is full.",
  not_in_squad: "You're not in that squad.",
  not_friends: "You're not friends.",
  code_invalid: "Wrong code.",
  // code_expired: see codeExpiredMessage (the server uses it for two different reasons).
  // BackgroundErrorCode
  no_account: "Sign up first.",
  like_not_found: "Game no longer saved.",
  consent_required: "Allow data sharing to sign up.",
  not_configured: "Jamful isn't set up correctly.",
  network_error: "Couldn't reach Jamful. Try again.",
  timeout: "Couldn't reach Jamful. Try again.",
  no_random_game: "No games right now. Try again later.",
  not_likeable: "Can't save this page.",
  squad_invite_gone: "That invite no longer works.",
  not_curatable: "Can't curate this page.",
  auth_failed: "Couldn't sign in. Try again.",
  email_flow_missing: "Enter your email again.",
};

/**
 * The server sends `code_expired` both when the code timed out and after too many wrong tries
 * (apps/worker/src/email.ts). `messageForErrorCode` leaves it unmapped so the background passes the
 * server's message through, and this picks the matching copy, or neutral copy if it can't tell.
 */
function codeExpiredMessage(serverMessage: string | null | undefined): string {
  if (serverMessage && /too many/i.test(serverMessage)) return "Too many tries. Send a new code.";
  if (serverMessage && /expired/i.test(serverMessage)) return "Code expired. Send a new one.";
  return "That code no longer works. Send a new one.";
}

/** About what someone typed. These show under the field, everything else in the toast. */
const ABOUT_INPUT = new Set([
  "username_invalid",
  "username_reserved",
  "username_taken",
  "username_change_too_soon",
  "user_not_found",
  "cannot_add_self",
  "cannot_follow_self",
  "friend_code_not_found",
  "email_invalid",
  "email_in_use",
  "handle_not_found",
  "code_invalid",
  "code_expired",
  "rate_limited",
]);
export const isAboutInput = (error: unknown) => ABOUT_INPUT.has(errorCodeOf(error));

/** These say nothing useful by themselves, and trying again may help. */
const WORTH_ANOTHER_TRY = new Set(["network_error", "timeout", "invalid_request", "not_found", "sign_in_failed", "auth_failed", "unknown_error"]);
export const isWorthAnotherTry = (error: unknown) => WORTH_ANOTHER_TRY.has(errorCodeOf(error));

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
    return messageForErrorCode(errorCodeOf(error)) ?? sanitizeServerMessage(error.message, fallback) ?? fallback;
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
  if (error instanceof JamfulApiError) {
    // Without a code the answer was not the server's own, but a page from whatever stands in front of it.
    return error.code ?? (error.status === 401 ? "unauthorized" : error.status >= 500 ? "internal_error" : "unknown_error");
  }
  if (error instanceof DOMException && (error.name === "AbortError" || error.name === "TimeoutError")) return "timeout";
  if (error instanceof TypeError) return "network_error";
  return "unknown_error";
}
