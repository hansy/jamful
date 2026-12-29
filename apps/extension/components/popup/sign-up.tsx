/** Creating a Jamful account and signing in to one are the same: Google, X, Bluesky, or an email with a code. */
import { useRef, useState } from "react";
import type { OAuthProvider } from "@jamful/shared";
import { isPlausibleEmail } from "@jamful/extension-core";
import { cancelSignIn, confirmSignIn, startOAuth, startSignIn } from "../../lib/client";
import { useEmailFlow } from "../../lib/hooks";
import type { EmailFlow } from "../../lib/state";
import { errorCodeOf, isAboutInput, userFriendlyError } from "../../lib/user-facing-errors";
import { BlueskyLogo, Button, Check, cn, ErrorLine, FIELD, GoogleLogo, toastFailure, XLogo } from "../ui";
import type { Go } from "./app";
import { showFailure, showFormFailure, useWork } from "./work";

export function showSignInFailure(error: unknown, again: () => void) {
  if (errorCodeOf(error) === "misconfigured") toastFailure("Not available yet.");
  else showFailure(error, "Couldn't sign in.", again);
}

const BENEFITS = ["Get them back on a new computer", "Use Jamful in all your browsers", "Choose your own username"];

export function SignUp({ go, onCreated }: { go: Go; onCreated: () => void }) {
  const flow = useEmailFlow();
  // Kept here, so that going back from the code finds it still filled in.
  const [email, setEmail] = useState(flow?.email ?? "");
  return flow ? (
    <Code flow={flow} onCreated={onCreated} />
  ) : (
    <div className="flex flex-col">
      <p className="text-[15px] leading-[22px] font-semibold">An account keeps your games and friends safe.</p>
      <ul className="mt-1.5 mb-4 text-sm text-ink-soft">
        {BENEFITS.map((text) => (
          <li key={text} className="flex h-6 items-center gap-2.5">
            <Check size={15} strokeWidth={3} className="shrink-0 text-amber" />
            {text}
          </li>
        ))}
      </ul>
      <Providers go={go} />
      <div className="mt-0.5 mb-3 flex items-center gap-3 text-[13px] leading-4 text-muted before:h-px before:flex-1 before:bg-line after:h-px after:flex-1 after:bg-line">
        or
      </div>
      <Email email={email} onChange={setEmail} />
      <p className="mt-3 text-center text-[13px] leading-[18px] text-muted">Already have one? Sign in the same way.</p>
    </div>
  );
}

function Providers({ go }: { go: Go }) {
  const [busy, run] = useWork();
  const start = (provider: OAuthProvider) =>
    void run(
      "start",
      () => startOAuth(provider),
      (e) => showSignInFailure(e, () => start(provider)),
    );
  return (
    <div className="flex flex-col gap-2">
      <Button size="lg" disabled={busy("start")} onClick={() => start("google")}>
        <GoogleLogo />
        Continue with Google
      </Button>
      <Button size="lg" disabled={busy("start")} onClick={() => start("x")}>
        <XLogo />
        Continue with X
      </Button>
      <Button size="lg" disabled={busy("start")} onClick={() => start("bluesky")}>
        <BlueskyLogo />
        Continue with Bluesky
      </Button>
      <OtherAccountLink className="-mt-1 self-center" go={go} />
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
  const start = (name: string) =>
    void run(
      "start",
      () => startOAuth("bluesky", name),
      (failure) =>
        isAboutInput(failure)
          ? setError(userFriendlyError(failure, "Couldn't sign in."))
          : showSignInFailure(failure, () => start(name)),
    );
  return (
    <form
      className="flex flex-col gap-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        const name = handle.trim().replace(/^@/, "");
        if (!name) return input.current?.focus();
        setError(null);
        start(name);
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

function Email({ email, onChange }: { email: string; onChange: (email: string) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, run] = useWork();
  const send = () =>
    void run(
      "send",
      () => startSignIn(email),
      (failure) => showFormFailure(failure, setError, "Couldn't send the code.", send),
    );
  return (
    <form
      noValidate
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        if (!isPlausibleEmail(email)) return setError("Check the email address.");
        setError(null);
        send();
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

function Code({ flow, onCreated }: { flow: EmailFlow; onCreated: () => void }) {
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
        showFormFailure(failure, setError, "Couldn't check the code.", () => send(digits));
        // The next digit starts over.
        input.current?.select();
      },
    ).then((signedIn) => signedIn?.created && onCreated());

  const again = () =>
    void run(
      "again",
      () => startSignIn(flow.email),
      (failure) => showFormFailure(failure, setError, "Couldn't send the code.", again),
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
          again();
        }}
      >
        Send again
      </Button>
    </div>
  );
}
