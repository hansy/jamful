/** Signing up and signing in are the same: Google, X, Bluesky, or an email with a code. */
import { useRef, useState } from "react";
import type { OAuthProvider } from "@jamful/shared";
import { isPlausibleEmail } from "@jamful/extension-core";
import { cancelSignIn, confirmSignIn, startOAuth, startSignIn } from "../../lib/client";
import { useEmailFlow } from "../../lib/hooks";
import type { EmailFlow } from "../../lib/state";
import { errorCodeOf, userFriendlyError } from "../../lib/user-facing-errors";
import { BlueskyLogo, Button, cn, ErrorLine, FIELD, GoogleLogo, XLogo } from "../ui";
import type { Go } from "./app";
import { useWork } from "./work";

export const oauthError = (error: unknown) =>
  errorCodeOf(error) === "misconfigured" ? "Not available yet." : userFriendlyError(error, "Couldn't sign in. Try again.");

/** `error`: a sign-in in a tab that did not work out. */
export function SignUp({ error, go }: { error: string | null; go: Go }) {
  const flow = useEmailFlow();
  // Kept here, so that going back from the code finds it still filled in.
  const [email, setEmail] = useState(flow?.email ?? "");
  // Only what was tried last says what went wrong.
  const [tried, setTried] = useState<"provider" | "email" | null>(null);
  return flow ? (
    <Code flow={flow} />
  ) : (
    <>
      <Providers failed={tried ? null : error} onTry={() => setTried("provider")} quiet={tried === "email"} go={go} />
      <div className="flex items-center gap-3 text-[13px] leading-4 text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
        or
      </div>
      <Email email={email} onChange={setEmail} onTry={() => setTried("email")} quiet={tried === "provider"} />
    </>
  );
}

function Providers({
  failed,
  onTry,
  quiet,
  go,
}: {
  failed: string | null;
  onTry: () => void;
  quiet: boolean;
  go: Go;
}) {
  const [busy, run] = useWork();
  const [error, setError] = useState<{ provider: OAuthProvider; message: string } | null>(null);
  const start = (provider: OAuthProvider) => {
    onTry();
    setError(null);
    void run(
      "start",
      () => startOAuth(provider),
      (e) => setError({ provider, message: oauthError(e) }),
    );
  };
  const under = (provider: OAuthProvider) => <ErrorLine>{!quiet && error?.provider === provider ? error.message : null}</ErrorLine>;
  return (
    <div className="flex flex-col gap-2.5">
      <Button size="lg" disabled={busy("start")} onClick={() => start("google")}>
        <GoogleLogo />
        Continue with Google
      </Button>
      {under("google")}
      <Button size="lg" disabled={busy("start")} onClick={() => start("x")}>
        <XLogo />
        Continue with X
      </Button>
      {under("x")}
      <Button size="lg" disabled={busy("start")} onClick={() => start("bluesky")}>
        <BlueskyLogo />
        Continue with Bluesky
      </Button>
      {under("bluesky")}
      <ErrorLine>{error ? null : failed}</ErrorLine>
      <OtherAccountLink className="self-center" go={go} />
    </div>
  );
}

/** For the few whose account isn't on Bluesky's own host. */
export function OtherAccountLink({ className, go }: { className?: string; go: Go }) {
  return (
    <button
      type="button"
      data-opens="atproto"
      className={cn("h-8 text-[13px] font-medium text-muted hover:text-ink", className)}
      onClick={() => go("atproto")}
    >
      Use another AT Protocol account
    </button>
  );
}

/** Asks for the handle, which says where the account signs in. Also from Settings, to add it to the account. */
export function OtherAccount() {
  const [handle, setHandle] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, run] = useWork();
  const input = useRef<HTMLInputElement>(null);
  return (
    <form
      className="flex flex-col gap-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        const name = handle.trim().replace(/^@/, "");
        if (!name) return input.current?.focus();
        setError(null);
        void run(
          "start",
          () => startOAuth("bluesky", name),
          (failure) => setError(oauthError(failure)),
        );
      }}
    >
      <input
        ref={input}
        autoFocus
        aria-label="AT Protocol handle"
        aria-invalid={!!error}
        placeholder="Handle"
        value={handle}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        onChange={(e) => {
          setHandle(e.target.value);
          setError(null);
        }}
        className={cn(FIELD, "shrink-0")}
      />
      <ErrorLine>{error}</ErrorLine>
      <Button type="submit" size="lg" variant="amber" disabled={busy("start")}>
        Continue
      </Button>
    </form>
  );
}

function Email({
  email,
  onChange,
  onTry,
  quiet,
}: {
  email: string;
  onChange: (email: string) => void;
  onTry: () => void;
  quiet: boolean;
}) {
  const [failure, setError] = useState<string | null>(null);
  const error = quiet ? null : failure;
  const [busy, run] = useWork();
  return (
    <form
      noValidate
      className="flex flex-col gap-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        onTry();
        if (!isPlausibleEmail(email)) return setError("Check the email address.");
        setError(null);
        void run(
          "send",
          () => startSignIn(email),
          (reason) =>
            setError(
              errorCodeOf(reason) === "email_invalid"
                ? "Check the email address."
                : userFriendlyError(reason, "Couldn't send the code. Try again."),
            ),
        );
      }}
    >
      <input
        type="email"
        aria-label="Email"
        aria-invalid={!!error}
        placeholder="Email"
        value={email}
        autoComplete="email"
        onChange={(e) => {
          onChange(e.target.value);
          setError(null);
        }}
        className={cn(FIELD, "shrink-0")}
      />
      <ErrorLine>{error}</ErrorLine>
      <Button type="submit" size="lg" variant="amber" disabled={busy("send")}>
        Send code
      </Button>
    </form>
  );
}

const DIGITS = 6;

function Code({ flow }: { flow: EmailFlow }) {
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, run] = useWork();
  const input = useRef<HTMLInputElement>(null);
  const working = busy("code") || busy("again");

  const send = (digits: string) =>
    void run(
      "code",
      () => confirmSignIn(digits),
      (failure) => {
        // It ran out, and with it the address it was sent to.
        if (errorCodeOf(failure) === "email_flow_missing") return void cancelSignIn();
        setError(userFriendlyError(failure, "Couldn't check the code. Try again."));
        // The next digit starts over.
        input.current?.select();
      },
    );

  return (
    <div className="flex flex-col gap-3">
      <div className="text-sm leading-[17px] break-words text-muted">{flow.email}</div>
      {/* One real field over six boxes, so typing, deleting and pasting work as in any other. */}
      <div className="group relative flex gap-2">
        {Array.from({ length: DIGITS }, (_, i) => (
          <span
            key={i}
            aria-hidden="true"
            className={cn(
              "flex h-14 flex-1 items-center justify-center rounded-tile border bg-surface text-[22px] font-semibold",
              error ? "border-danger" : cn("border-line", i === code.length && "group-focus-within:border-amber"),
            )}
          >
            {code[i]}
          </span>
        ))}
        <input
          ref={input}
          autoFocus
          inputMode="numeric"
          autoComplete="one-time-code"
          aria-label="6-digit code"
          aria-invalid={!!error}
          readOnly={working}
          value={code}
          onChange={(e) => {
            const digits = e.target.value.replace(/\D/g, "").slice(0, DIGITS);
            setCode(digits);
            setError(null);
            if (digits.length === DIGITS) send(digits);
          }}
          className="absolute inset-0 size-full cursor-text opacity-0"
        />
      </div>
      <ErrorLine className="px-0.5!">{error}</ErrorLine>
      <Button
        variant="ghost"
        className="self-center"
        disabled={working}
        onClick={() => {
          setCode("");
          setError(null);
          input.current?.focus();
          void run(
            "again",
            () => startSignIn(flow.email),
            (failure) => setError(userFriendlyError(failure, "Couldn't send the code. Try again.")),
          );
        }}
      >
        Send again
      </Button>
    </div>
  );
}
