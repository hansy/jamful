/**
 * Talks to the extension through `externally_connectable`. Chrome only defines `chrome.runtime` on a
 * page an installed extension lists, so no runtime, or no answer, means Jamful can't be reached.
 */
import { useEffect, useState } from "react";
import type { ExternalError, ExternalMessage, ExternalPingResponse, ExternalRelationResponse } from "@jamful/shared";

import { EXTENSION_ID } from "#/lib/site-config";

type Runtime = {
  sendMessage: (id: string, message: unknown, reply: (response: unknown) => void) => void;
  lastError?: unknown;
};

/** What only asks. Anything else does something, which a page shown inside another one never does. */
const ASKING: ExternalMessage["type"][] = ["jamful:ping", "jamful:relation"];

/** Null when nothing that looks like Jamful answered in time. */
export function send<R extends { ok: true } = { ok: true }>(
  message: ExternalMessage,
  timeoutMs = 20_000,
): Promise<R | ExternalError | null> {
  const runtime = (globalThis as { chrome?: { runtime?: Runtime } }).chrome?.runtime;
  if (!runtime?.sendMessage || (window.top !== window && !ASKING.includes(message.type))) return Promise.resolve(null);
  return new Promise((resolve) => {
    const timer = setTimeout(() => resolve(null), timeoutMs);
    const finish = (value: unknown) => {
      clearTimeout(timer);
      const known = typeof (value as { ok?: unknown } | null)?.ok === "boolean";
      resolve(known ? (value as R | ExternalError) : null);
    };
    try {
      // Reading lastError marks it as handled, so Chrome does not log it.
      runtime.sendMessage(EXTENSION_ID, message, (response) => finish(runtime.lastError ? null : response));
    } catch {
      finish(null);
    }
  });
}

export type ExtensionState = "checking" | "here" | "absent";

export function useExtension(): ExtensionState {
  const [state, setState] = useState<ExtensionState>("checking");
  useEffect(() => {
    let live = true;
    void send<ExternalPingResponse>({ type: "jamful:ping" }, 3000).then(
      (reply) => live && setState(reply?.ok ? "here" : "absent"),
    );
    return () => {
      live = false;
    };
  }, []);
  return state;
}

export type RelationReply = ExternalRelationResponse;
