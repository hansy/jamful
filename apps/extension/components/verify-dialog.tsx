import { useEffect, useRef, useState } from "react";
import { ensureAccount, linkX, requestSocialConsent } from "../lib/client";
import { JamfulClientError } from "../lib/user-facing-errors";
import { EmailSheet } from "./email-sheet";
import { Close, Mail, XLogo } from "./icons";
import { ErrorLine, IconButton } from "./ui";
import { useAction } from "./use-action";

const OPTION =
  "flex h-[52px] w-full shrink-0 items-center gap-3 rounded-row bg-surface px-3.5 text-left text-[15px] font-medium text-ink transition-colors duration-150 hover:bg-field";

/**
 * Asks for a verified email or X before something that needs one (sending
 * feedback). Picking email swaps this card for the email sheet.
 */
export function VerifyDialog({
  title,
  leaving,
  onVerified,
  onClose,
}: {
  title: string;
  leaving: boolean;
  onVerified: () => void;
  onClose: () => void;
}) {
  const [email, setEmail] = useState(false);
  // Once verified, stay on the email sheet while everything animates out (no flash of this card).
  const verifiedNow = useRef(false);
  const start = useAction();

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !email) onClose();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [email, onClose]);

  /** Verifying needs an account to attach to; make one first if there is none. */
  const withAccount = () => {
    // Gesture-bound (Firefox consent): ask before any await.
    const consent = requestSocialConsent();
    return consent.then((ok) => {
      if (!ok) throw new JamfulClientError("consent_required", "");
      return ensureAccount();
    });
  };

  if (email) {
    return (
      <EmailSheet
        mode="verify"
        leaving={leaving}
        onDone={(r) => {
          if (!r.me.can_customize_username) return;
          verifiedNow.current = true;
          onVerified();
        }}
        onClose={() => {
          if (!verifiedNow.current) setEmail(false);
        }}
      />
    );
  }

  return (
    <div
      data-leaving={leaving}
      className="scrim fixed inset-0 z-50 flex items-end justify-center bg-black/70 sm:items-center"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(e) => e.stopPropagation()}
        className="sheet relative flex w-full flex-col gap-2 rounded-t-[24px] border-t border-line bg-raised px-5 pt-7 pb-7 sm:w-[400px] sm:rounded-[22px] sm:border"
      >
        <IconButton aria-label="Cancel" onClick={onClose} className="absolute top-3 right-3 size-10 text-muted">
          <Close size={18} />
        </IconButton>
        <h2 className="pr-10 pb-3 font-display text-[22px] leading-tight font-bold">{title}</h2>
        <button
          type="button"
          className={OPTION}
          disabled={start.pending}
          onClick={() => {
            void start.run(withAccount(), "Couldn't start.").then((me) => {
              if (me) setEmail(true);
            });
          }}
        >
          <Mail className="shrink-0 text-muted" />
          Verify with email
        </button>
        <button
          type="button"
          className={OPTION}
          disabled={start.pending}
          onClick={() => {
            void start
              .run(
                withAccount().then(() => linkX()),
                "Couldn't link X.",
              )
              .then((r) => {
                if (r?.me.can_customize_username) onVerified();
              });
          }}
        >
          <XLogo className="shrink-0 text-muted" />
          Verify with X
        </button>
        <ErrorLine className="px-0">{start.error}</ErrorLine>
      </div>
    </div>
  );
}
