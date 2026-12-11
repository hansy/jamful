import { useState } from "react";
import { isPlausibleEmail, normalizeEmailCode } from "@jamful/extension-core";
import type { Me } from "@jamful/shared";
import { cancelEmailFlow, confirmEmailCode, startEmailRecovery, startEmailVerification } from "../lib/client";
import { useEmailFlow } from "../lib/hooks";
import { cn } from "../lib/utils";
import { Close } from "./icons";
import { Button, FIELD, IconButton } from "./ui";
import { useAction } from "./use-action";

const CODE_LENGTH = 6;

/**
 * Bottom sheet for the email code: the address first, then six boxes for the
 * code. The X in the corner closes it, cancelling a code that is on its way.
 */
export function EmailSheet({
  mode,
  leaving,
  onDone,
  onClose,
}: {
  mode: "verify" | "recover";
  leaving: boolean;
  onDone?: (r: { me: Me; switchedAccount: boolean }) => void;
  onClose: () => void;
}) {
  const flow = useEmailFlow();
  const [email, setEmail] = useState("");
  const [code, setCode] = useState("");
  const [local, setLocal] = useState<string | null>(null);
  const send = useAction();
  const confirm = useAction();
  const cancel = useAction();

  const close = () => {
    if (!flow) return onClose();
    void cancel.run(cancelEmailFlow(), "Couldn't cancel.").then(() => onClose());
  };

  const submitCode = (value: string) => {
    const c = normalizeEmailCode(value);
    if (!c) return setLocal("Enter all 6 digits.");
    setLocal(null);
    void confirm.run(confirmEmailCode(c), "Couldn't confirm the code.").then((r) => {
      if (r) {
        onDone?.(r);
        onClose();
      } else {
        setCode("");
      }
    });
  };

  return (
    <div
      data-leaving={leaving}
      className="scrim fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center"
      onClick={() => (flow ? undefined : onClose())}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={mode === "verify" ? "Verify your email" : "Sign in with email"}
        onClick={(e) => e.stopPropagation()}
        className="sheet relative w-full rounded-t-[24px] border-t border-line bg-raised px-5 pt-7 pb-8 sm:w-[400px] sm:rounded-[22px] sm:border"
      >
        <IconButton
          aria-label="Cancel"
          disabled={cancel.pending}
          onClick={close}
          className="absolute top-3 right-3 size-10 text-muted"
        >
          <Close size={18} />
        </IconButton>
        <h2 className="pr-10 font-display text-[22px] leading-tight font-bold">
          {mode === "verify" ? "Verify your email" : "Sign in with email"}
        </h2>

        {!flow ? (
          <form
            className="flex flex-col"
            onSubmit={(e) => {
              e.preventDefault();
              if (!isPlausibleEmail(email)) return setLocal("Check the email address.");
              setLocal(null);
              const p = mode === "verify" ? startEmailVerification(email) : startEmailRecovery(email);
              void send.run(p, "Couldn't send the code.");
            }}
          >
            <p className="mt-2 text-sm leading-snug text-muted">We'll send you a confirmation email with a code.</p>
            <input
              autoFocus
              type="email"
              aria-label="Email"
              placeholder="Email"
              value={email}
              autoComplete="email"
              onChange={(e) => {
                setEmail(e.target.value);
                setLocal(null);
                send.clear();
              }}
              className={cn(FIELD, "mt-5 h-[50px]")}
            />
            <p role="alert" className="h-6 px-4 pt-1.5 text-[13px] text-danger">
              {local ?? send.error}
            </p>
            <Button type="submit" variant="amber" disabled={send.pending} className="mt-1 h-[50px] text-[15px]">
              Send code
            </Button>
          </form>
        ) : (
          <form
            className="flex flex-col"
            onSubmit={(e) => {
              e.preventDefault();
              submitCode(code);
            }}
          >
            <p className="mt-2 text-sm leading-snug text-muted">
              Enter the code we sent to <span className="font-medium break-words text-ink-soft">{flow.email}</span>.
            </p>
            {/* One real field over six boxes: typing, deleting and pasting all behave like a normal input. */}
            <div className="relative mt-5">
              <div aria-hidden="true" className="grid grid-cols-6 gap-2">
                {Array.from({ length: CODE_LENGTH }, (_, i) => (
                  <div
                    key={i}
                    className={cn(
                      "flex h-[58px] items-center justify-center rounded-[14px] border bg-surface font-display text-2xl font-bold transition-colors duration-150",
                      i === Math.min(code.length, CODE_LENGTH - 1) ? "border-amber" : "border-line",
                    )}
                  >
                    {code[i] ? <span className="pop">{code[i]}</span> : null}
                  </div>
                ))}
              </div>
              <input
                autoFocus
                inputMode="numeric"
                aria-label="6-digit code"
                value={code}
                maxLength={CODE_LENGTH}
                autoComplete="one-time-code"
                disabled={confirm.pending}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, "").slice(0, CODE_LENGTH);
                  setCode(digits);
                  setLocal(null);
                  confirm.clear();
                  if (digits.length === CODE_LENGTH) submitCode(digits);
                }}
                className="absolute inset-0 size-full cursor-text opacity-0"
              />
            </div>
            <p role="alert" className="h-6 px-1 pt-1.5 text-[13px] text-danger">
              {local ?? confirm.error ?? cancel.error}
            </p>
            <Button
              type="submit"
              variant="amber"
              disabled={code.length < CODE_LENGTH || confirm.pending}
              className="mt-1 h-[50px] text-[15px]"
            >
              Confirm
            </Button>
          </form>
        )}
      </div>
    </div>
  );
}
