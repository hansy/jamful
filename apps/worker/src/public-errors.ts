import { errorMessage } from "./db";

const SIGN_IN_UNAVAILABLE_MESSAGE =
  "Jamful sign-in is temporarily unavailable. Try again later.";
const SIGN_IN_FAILED_MESSAGE =
  "Jamful couldn't finish signing you in with X. Try again.";

export function logWorkerEvent(
  event: string,
  details: Record<string, unknown> = {},
): void {
  console.error("[jamful]", event, JSON.stringify(details));
}

export function logWorkerError(
  event: string,
  error: unknown,
  details: Record<string, unknown> = {},
): void {
  console.error(
    "[jamful]",
    event,
    JSON.stringify({
      ...details,
      error: errorMessage(error),
    }),
  );
}

export function signInUnavailableMessage(): string {
  return SIGN_IN_UNAVAILABLE_MESSAGE;
}

export function signInFailedMessage(): string {
  return SIGN_IN_FAILED_MESSAGE;
}
