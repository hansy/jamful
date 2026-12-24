import { useCallback, useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { INVITE_TTL_MS, PRODUCT_METADATA, type UserPreview } from "@jamful/shared";
import { CircleAlert, CircleCheck, Link2Off, Loader2, Plus, RotateCw } from "lucide-react";

import { Character } from "#/components/character";
import { Page } from "#/components/page";
import {
  acceptInviteInExtension,
  detectBrowserSupport,
  pingExtension,
  type BrowserSupport,
} from "#/lib/extension-bridge";
import { outlineButton, primaryButton } from "#/lib/button-classes";
import { fetchInvitePreview, type InvitePreviewResult } from "#/lib/invite-api";

type PreviewState = { status: "loading" } | InvitePreviewResult;

type ExtensionState =
  | { status: "checking" }
  | { status: "ready"; version: string }
  | { status: "missing"; browser: BrowserSupport };

type AcceptState =
  | { status: "idle" }
  | { status: "pending" }
  | { status: "accepted"; friend: UserPreview }
  | { status: "already_friends" }
  | { status: "failed"; message: string; retryable: boolean };

const INVITE_TTL_DAYS = Math.round(INVITE_TTL_MS / (24 * 60 * 60 * 1000));

/** Turns an `ExternalAcceptInviteResponse` error into copy. */
function describeAcceptError(error: string): { message: string; retryable: boolean } {
  switch (error) {
    case "cannot_add_self":
      return {
        message: "This is your own invite link. Share it with a friend so they can add you.",
        retryable: false,
      };
    case "rate_limited":
      return { message: "Too many attempts. Wait a minute and try again.", retryable: true };
    case "no_account":
    case "unauthorized":
      // The extension keeps the invite and accepts it once you are in.
      return { message: "Sign up in Jamful to become friends.", retryable: false };
    case "timeout":
      return { message: "Jamful didn't respond in time. Try again.", retryable: true };
    default:
      // The extension may send an API error code or a human-readable message.
      if (/^[a-z0-9_:.-]+$/i.test(error)) {
        return {
          message: "Something went wrong while accepting this invite. Try again.",
          retryable: true,
        };
      }
      return { message: error, retryable: true };
  }
}

export function InvitePage({ code }: { code: string }) {
  const [preview, setPreview] = useState<PreviewState>({ status: "loading" });
  const [extension, setExtension] = useState<ExtensionState>({ status: "checking" });
  const [accept, setAccept] = useState<AcceptState>({ status: "idle" });
  const [attempt, setAttempt] = useState(0);

  // Everything runs client-side so the server render never needs the invite.
  useEffect(() => {
    const controller = new AbortController();
    setPreview({ status: "loading" });
    fetchInvitePreview(code, { signal: controller.signal }).then((result) => {
      if (!controller.signal.aborted) setPreview(result);
    });
    return () => controller.abort();
  }, [code, attempt]);

  useEffect(() => {
    let cancelled = false;
    pingExtension().then((result) => {
      if (cancelled) return;
      setExtension(
        result.status === "ok"
          ? { status: "ready", version: result.response.version }
          : { status: "missing", browser: detectBrowserSupport() },
      );
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const onAccept = useCallback(async () => {
    setAccept({ status: "pending" });

    const ping = await pingExtension();
    if (ping.status !== "ok") {
      setExtension({ status: "missing", browser: detectBrowserSupport() });
      setAccept({ status: "idle" });
      return;
    }

    const result = await acceptInviteInExtension(code);
    if (result.status !== "ok") {
      const timedOut = result.status === "no_response" && result.detail === "timeout";
      setAccept({
        status: "failed",
        ...(timedOut
          ? describeAcceptError("timeout")
          : {
              message: "Jamful stopped responding. Make sure the extension is enabled, then try again.",
              retryable: true,
            }),
      });
      return;
    }

    const response = result.response;
    if (response.ok) {
      setAccept({ status: "accepted", friend: response.friend });
      return;
    }
    if (response.error === "already_friends") {
      setAccept({ status: "already_friends" });
      return;
    }
    if (response.error === "invite_not_found") {
      setAccept({ status: "idle" });
      setPreview({ status: "not_found" });
      return;
    }
    setAccept({ status: "failed", ...describeAcceptError(response.error) });
  }, [code]);

  return (
    <InviteShell>
      <InviteBody
        preview={preview}
        extension={extension}
        accept={accept}
        onAccept={onAccept}
        onRetryPreview={() => setAttempt((n) => n + 1)}
      />
    </InviteShell>
  );
}

function InviteShell({ children }: { children: React.ReactNode }) {
  return (
    <Page>
      <section className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-5 py-10">
        <div className="flex flex-col items-center gap-6 rounded-[14px] border-2 border-ink px-6 py-10 text-center sm:px-8">
          <div aria-live="polite" className="contents">
            {children}
          </div>
        </div>
      </section>
    </Page>
  );
}

/** Rendered for malformed, unknown, reset, or expired invite links. */
function InviteNotFound() {
  return (
    <StatusBlock
      icon={<Link2Off className="size-7" />}
      title="This invite link doesn't work"
      description={`It may have expired or been reset. Invite links last ${INVITE_TTL_DAYS} days. Ask your friend to send you a fresh one from Jamful.`}
    >
      <Link className={outlineButton} to="/">
        What is Jamful?
      </Link>
    </StatusBlock>
  );
}

/** Full page for links the router rejects before rendering `InvitePage`. */
export function BrokenInvitePage() {
  return (
    <InviteShell>
      <InviteNotFound />
    </InviteShell>
  );
}

function InviteBody({
  preview,
  extension,
  accept,
  onAccept,
  onRetryPreview,
}: {
  preview: PreviewState;
  extension: ExtensionState;
  accept: AcceptState;
  onAccept: () => void;
  onRetryPreview: () => void;
}) {
  if (preview.status === "loading") {
    return (
      <>
        <span className="size-16 animate-pulse rounded-full bg-pale" aria-hidden="true" />
        <div className="flex w-full flex-col items-center gap-3" aria-hidden="true">
          <span className="h-7 w-3/4 animate-pulse rounded-md bg-pale" />
          <span className="h-4 w-2/3 animate-pulse rounded-md bg-pale" />
        </div>
        <p className="sr-only">Loading invite…</p>
      </>
    );
  }

  if (preview.status === "not_found") {
    return <InviteNotFound />;
  }

  if (preview.status === "error" || preview.status === "rate_limited") {
    return (
      <StatusBlock
        icon={<CircleAlert className="size-7" />}
        title="We couldn't load this invite"
        description={
          preview.status === "rate_limited"
            ? "Too many requests right now. Wait a minute and try again."
            : "Jamful couldn't be reached. Check your connection and try again."
        }
      >
        <button type="button" className={outlineButton} onClick={onRetryPreview}>
          <RotateCw />
          Try again
        </button>
      </StatusBlock>
    );
  }

  const inviter = preview.preview.inviter;

  if (accept.status === "accepted" || accept.status === "already_friends") {
    const friendName = accept.status === "accepted" ? accept.friend.username : inviter.username;
    return (
      <>
        <div className="relative">
          <Character seed={friendName} className="[&>svg]:h-[77px] [&>svg]:w-16" />
          <span className="absolute -right-1 -bottom-1 rounded-full bg-white p-0.5">
            <CircleCheck className="size-6 text-ink" aria-hidden="true" />
          </span>
        </div>
        <div className="flex flex-col gap-2">
          <h1 className="text-2xl font-bold tracking-tight text-balance">
            {accept.status === "accepted" ? "You and " : "You're already friends with "}
            <span className="whitespace-nowrap">{friendName}</span>
            {accept.status === "accepted" ? " are friends" : null}
          </h1>
          <p className="leading-7 text-mid text-pretty">
            Open Jamful from your browser toolbar to see when {friendName} is playing one of
            their liked games.
          </p>
        </div>
      </>
    );
  }

  return (
    <>
      <Character seed={inviter.username} className="[&>svg]:h-[77px] [&>svg]:w-16" />
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold tracking-tight text-balance">
          <span className="whitespace-nowrap">{inviter.username}</span> invited you to be friends on
          Jamful
        </h1>
      </div>

      <AcceptArea extension={extension} accept={accept} onAccept={onAccept} inviterName={inviter.username} />
    </>
  );
}

function AcceptArea({
  extension,
  accept,
  onAccept,
  inviterName,
}: {
  extension: ExtensionState;
  accept: AcceptState;
  onAccept: () => void;
  inviterName: string;
}) {
  if (extension.status === "checking") {
    return (
      <button type="button" className={`${primaryButton} w-full`} disabled>
        <Loader2 className="animate-spin" />
        Looking for Jamful…
      </button>
    );
  }

  if (extension.status === "missing") {
    if (extension.browser !== "supported") {
      return (
        <div className="flex w-full flex-col gap-3 rounded-lg bg-pale p-4 text-left text-sm leading-6 text-mid">
          <p className="font-medium text-ink">
            {extension.browser === "mobile"
              ? "Open this link on a computer"
              : "Open this link in Chrome"}
          </p>
          <p>
            Jamful is a browser extension for Chrome and other Chromium browsers. Open this link
            there with Jamful installed to accept, or send {inviterName} a friend request by
            username from the Jamful extension.
          </p>
          <a
            className="font-medium text-ink underline underline-offset-4"
            href={PRODUCT_METADATA.chromeStoreUrl}
            rel="noreferrer"
            target="_blank"
          >
            Jamful on the Chrome Web Store
          </a>
        </div>
      );
    }

    return (
      <div className="flex w-full flex-col items-center gap-4">
        <a
          className={`${primaryButton} w-full`}
          href={PRODUCT_METADATA.chromeStoreUrl}
          rel="noreferrer"
          target="_blank"
        >
          <Plus />
          Add Jamful to Chrome
        </a>
        <p className="text-sm leading-6 text-mid text-pretty">
          Jamful is free and works without an account. After installing, reopen this link to
          accept the invite. Already installed? Make sure Jamful is enabled and up to date, then
          reopen this link.
        </p>
        <button type="button" className={`${outlineButton} w-full`} onClick={() => window.location.reload()}>
          <RotateCw />
          I've installed it, reload
        </button>
      </div>
    );
  }

  const pending = accept.status === "pending";
  return (
    <div className="flex w-full flex-col items-center gap-3">
      {accept.status === "failed" ? (
        <p
          role="alert"
          className="w-full rounded-lg border-2 border-ink px-3 py-2 text-sm leading-6"
        >
          {accept.message}
        </p>
      ) : null}
      {accept.status === "failed" && !accept.retryable ? null : (
        <button type="button" className={`${primaryButton} w-full`} onClick={onAccept} disabled={pending}>
          {pending ? (
            <Loader2 className="animate-spin" />
          ) : null}
          {pending ? "Accepting…" : accept.status === "failed" ? "Try again" : "Accept invite"}
        </button>
      )}
    </div>
  );
}

function StatusBlock({
  icon,
  title,
  description,
  children,
}: {
  icon: React.ReactNode;
  title: string;
  description: string;
  children?: React.ReactNode;
}) {
  return (
    <>
      <span className="flex size-16 items-center justify-center rounded-full bg-pale text-mid">
        {icon}
      </span>
      <div className="flex flex-col gap-2">
        <h1 className="text-2xl font-bold tracking-tight text-balance">{title}</h1>
        <p className="leading-7 text-mid text-pretty">{description}</p>
      </div>
      {children}
    </>
  );
}
