import { errorMessage } from "./db";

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
