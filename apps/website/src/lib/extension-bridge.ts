import type {
  ExternalAcceptInviteResponse,
  ExternalMessage,
  ExternalPingResponse,
  UserPreview,
} from "@jamful/shared";

import { EXTENSION_ID } from "#/lib/site-config";

/**
 * Talks to the Jamful extension through `externally_connectable`.
 *
 * Chrome only defines `chrome.runtime` on a web page when at least one
 * installed extension lists the page in `externally_connectable.matches`.
 * Other browsers never define it. So "no runtime" means "Jamful is not
 * reachable from this page", and a runtime that does not answer means some
 * other extension exposed it, or Jamful is disabled or too old.
 */

type ChromeRuntimeLike = {
  sendMessage: (
    extensionId: string,
    message: unknown,
    callback: (response: unknown) => void,
  ) => void;
  lastError?: { message?: string } | undefined;
};

type ResponseFor<M extends ExternalMessage> = M extends { type: "jamful:ping" }
  ? ExternalPingResponse
  : ExternalAcceptInviteResponse;

export type ExtensionSendResult<T> =
  | { status: "ok"; response: T }
  /** `chrome.runtime` is not available on this page. */
  | { status: "unavailable" }
  /** The runtime exists but Jamful did not answer with a valid response. */
  | { status: "no_response"; detail?: string };

export const PING_TIMEOUT_MS = 3_000;
/** Accepting may create an account first, so allow time for two API calls. */
export const ACCEPT_TIMEOUT_MS = 20_000;

function getRuntime(): ChromeRuntimeLike | null {
  const chromeGlobal = (globalThis as { chrome?: { runtime?: unknown } }).chrome;
  const runtime = chromeGlobal?.runtime as Partial<ChromeRuntimeLike> | undefined;
  return runtime && typeof runtime.sendMessage === "function"
    ? (runtime as ChromeRuntimeLike)
    : null;
}

export function isExtensionRuntimeAvailable(): boolean {
  return getRuntime() !== null;
}

function isUserPreview(value: unknown): value is UserPreview {
  if (!value || typeof value !== "object") return false;
  const v = value as Record<string, unknown>;
  return (
    typeof v.id === "string" &&
    typeof v.username === "string" &&
    (v.avatar_url === null || typeof v.avatar_url === "string") &&
    (v.x_username === null || v.x_username === undefined || typeof v.x_username === "string")
  );
}

function isPingResponse(value: unknown): value is ExternalPingResponse {
  return (
    !!value &&
    typeof value === "object" &&
    (value as { ok?: unknown }).ok === true &&
    typeof (value as { version?: unknown }).version === "string"
  );
}

function isAcceptResponse(value: unknown): value is ExternalAcceptInviteResponse {
  if (!value || typeof value !== "object") return false;
  const v = value as { ok?: unknown; friend?: unknown; error?: unknown };
  if (v.ok === true) return isUserPreview(v.friend);
  if (v.ok === false) return typeof v.error === "string";
  return false;
}

function isValidResponse<M extends ExternalMessage>(
  message: M,
  value: unknown,
): value is ResponseFor<M> {
  return message.type === "jamful:ping" ? isPingResponse(value) : isAcceptResponse(value);
}

export function sendToExtension<M extends ExternalMessage>(
  message: M,
  options: { timeoutMs: number; extensionId?: string },
): Promise<ExtensionSendResult<ResponseFor<M>>> {
  const runtime = getRuntime();
  if (!runtime) return Promise.resolve({ status: "unavailable" });

  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: ExtensionSendResult<ResponseFor<M>>) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(result);
    };
    const timer = setTimeout(
      () => finish({ status: "no_response", detail: "timeout" }),
      options.timeoutMs,
    );

    try {
      runtime.sendMessage(options.extensionId ?? EXTENSION_ID, message, (response) => {
        // Reading lastError marks it as handled, so Chrome does not log it.
        const lastError = runtime.lastError;
        if (lastError) {
          finish({ status: "no_response", detail: lastError.message });
          return;
        }
        if (isValidResponse(message, response)) {
          finish({ status: "ok", response });
        } else {
          finish({ status: "no_response", detail: "invalid_response" });
        }
      });
    } catch (error) {
      // Thrown synchronously for a malformed extension id, for example.
      finish({
        status: "no_response",
        detail: error instanceof Error ? error.message : String(error),
      });
    }
  });
}

export function pingExtension() {
  return sendToExtension({ type: "jamful:ping" }, { timeoutMs: PING_TIMEOUT_MS });
}

export function acceptInviteInExtension(code: string) {
  return sendToExtension(
    { type: "jamful:accept-invite", code },
    { timeoutMs: ACCEPT_TIMEOUT_MS },
  );
}

export type BrowserSupport = "supported" | "mobile" | "unsupported";

/** Rough check for copy only. Detection of the extension never depends on it. */
export function detectBrowserSupport(): BrowserSupport {
  if (typeof navigator === "undefined") return "supported";
  const nav = navigator as Navigator & {
    userAgentData?: { brands?: { brand: string }[]; mobile?: boolean };
  };
  const ua = nav.userAgent ?? "";
  const mobile = nav.userAgentData?.mobile ?? /Android|iPhone|iPad|iPod|Mobile/i.test(ua);
  if (mobile) return "mobile";
  const brands = nav.userAgentData?.brands?.map((b) => b.brand).join(" ") ?? "";
  const chromium = /Chromium|Google Chrome|Microsoft Edge|Brave|Opera/i.test(brands) ||
    (/(Chrome|Chromium|Edg)\//.test(ua) && !/Firefox|FxiOS|CriOS/.test(ua));
  return chromium ? "supported" : "unsupported";
}
