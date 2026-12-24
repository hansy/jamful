/** One path for signing up and signing in: an email, then a 6-digit code. */
import { useRef, useState } from "react";
import { isPlausibleEmail, normalizeEmailCode } from "@jamful/extension-core";
import type { Me } from "@jamful/shared";
import { cancelSignIn, confirmSignIn, startSignIn } from "../../lib/client";
import { useEmailFlow } from "../../lib/hooks";
import { Character } from "../character";
import { ErrorLine } from "../ui";
import { useAction } from "../use-action";

const CODE_LENGTH = 6;

export function SignUp({ onSignedIn }: { onSignedIn: (me: Me) => void }) {
  const flow = useEmailFlow();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [local, setLocal] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const send = useAction();
  const confirm = useAction();
  const submitting = useRef(false);

  const submitCode = (value: string) => {
    const digits = normalizeEmailCode(value);
    if (!digits || submitting.current) return;
    submitting.current = true;
    void confirm.run(confirmSignIn(digits), "Couldn't confirm the code.").then((me) => {
      submitting.current = false;
      if (!me) return setCode("");
      setDone(true);
      onSignedIn(me);
    });
  };

  // The finished flow is cleared before this screen is left; the email step must not flash back.
  if (done) return null;

  return (
    <div className="flex flex-col gap-3">
      <span className="mx-auto mt-6 mb-10 scale-[2]">
        <Character me />
      </span>
      {!flow ? (
        <form
          noValidate
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (!isPlausibleEmail(email)) return setLocal("Check the email address");
            setLocal(null);
            void send.run(startSignIn(email), "Couldn't send the code.");
          }}
        >
          <input
            autoFocus
            type="email"
            className="field"
            aria-label="Email"
            placeholder="Email"
            value={email}
            autoComplete="email"
            onChange={(e) => {
              setEmail(e.target.value);
              setLocal(null);
              send.clear();
            }}
          />
          <ErrorLine>{local ?? send.error}</ErrorLine>
          <button type="submit" className="btn solid" disabled={send.pending}>
            Send code
          </button>
        </form>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            submitCode(code);
          }}
        >
          <p className="text-center font-semibold break-words">{flow.email}</p>
          {/* One real field over six boxes: typing, deleting and pasting behave like a normal input. */}
          <div className="relative">
            <div aria-hidden="true" className="grid grid-cols-6 gap-2">
              {Array.from({ length: CODE_LENGTH }, (_, i) => (
                <span key={i} className="grid h-14 place-items-center rounded-xl border-2 border-ink text-2xl font-bold">
                  {code[i]}
                </span>
              ))}
            </div>
            <input
              autoFocus
              inputMode="numeric"
              aria-label="6-digit code"
              value={code}
              autoComplete="one-time-code"
              onChange={(e) => {
                const digits = e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH);
                setCode(digits);
                confirm.clear();
                if (digits.length === CODE_LENGTH) submitCode(digits);
              }}
              className="absolute inset-0 size-full rounded-xl text-base opacity-0 focus-visible:opacity-10"
            />
          </div>
          <ErrorLine>{confirm.error ?? send.error}</ErrorLine>
          <button type="submit" className="btn solid" disabled={code.length < CODE_LENGTH || confirm.pending}>
            Confirm
          </button>
          <div className="flex justify-between gap-2">
            <button
              type="button"
              className="btn"
              disabled={send.pending}
              onClick={() => {
                setCode("");
                confirm.clear();
                void send.run(startSignIn(flow.email), "Couldn't send the code.");
              }}
            >
              Resend
            </button>
            <button
              type="button"
              className="btn"
              onClick={() => {
                setEmail(flow.email);
                setCode("");
                confirm.clear();
                // Not through `send`: the email form must not start out disabled.
                void cancelSignIn().catch(() => undefined);
              }}
            >
              Change email
            </button>
          </div>
        </form>
      )}
    </div>
  );
}
