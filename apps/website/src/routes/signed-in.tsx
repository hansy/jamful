import { useEffect, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

import { CheckIcon, CloseIcon, Logo } from "#/components/ui";
import { send } from "#/lib/extension";
import { INVITE_RESPONSE_HEADERS } from "#/lib/invite-route";

/** Where a sign-in with Google, X or Bluesky ends (`OAUTH_DONE_PATH`). */
export const Route = createFileRoute("/signed-in")({
  headers: () => INVITE_RESPONSE_HEADERS,
  head: () => ({ meta: [{ title: "Jamful" }, { name: "robots", content: "noindex,nofollow" }] }),
  component: SignedIn,
});

type Result = "in" | "not";

/** The server never got to it, so the same code may still work. */
const NO_ANSWER = ["network_error", "timeout", "internal_error", "rate_limited"];

let finishing: Promise<Result> | undefined;

/** A code works once, so this runs once however often the page renders. */
function finish(): Promise<Result> {
  return (finishing ??= (async () => {
    const hash = new URLSearchParams(window.location.hash.slice(1));
    // Kept through a reload, after the code has left the address.
    const before = (window.history.state as { signedIn?: Result } | null)?.signedIn;
    const settle = (result: Result) => {
      window.history.replaceState(
        { ...window.history.state, signedIn: result },
        "",
        window.location.pathname + window.location.search,
      );
      return result;
    };
    const flow = hash.get("flow");
    const code = hash.get("code");
    if (!flow || !code) return hash.has("error") ? settle("not") : (before ?? "not");
    const reply = await send({ type: "jamful:signed-in", flow, code });
    // Out of reach: the popup reads the address itself, so the code has to stay in it.
    if (!reply) return "in";
    // It stays then too, for a reload or for the popup.
    if (!reply.ok && NO_ANSWER.includes(reply.error)) return "not";
    return settle(reply.ok ? "in" : "not");
  })());
}

function SignedIn() {
  const [result, setResult] = useState<Result>();
  useEffect(() => void finish().then(setResult), []);
  return (
    <main role="status" className="flex min-h-dvh flex-col items-center justify-center gap-5 p-4 text-center">
      {result ? (
        <>
          <span
            className={`flex size-16 items-center justify-center rounded-full bg-field ${result === "in" ? "text-live" : "text-danger"}`}
          >
            {result === "in" ? <CheckIcon size={30} /> : <CloseIcon />}
          </span>
          <h1 className="font-display text-[32px] leading-10 font-bold">
            {result === "in" ? "Signed in" : "Not signed in"}
          </h1>
          <p className="flex items-center gap-2.5 text-[17px] text-ink-soft">
            Open <Logo size={24} /> Jamful
          </p>
        </>
      ) : null}
    </main>
  );
}
