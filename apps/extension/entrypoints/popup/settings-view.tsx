import { useState } from "react";
import { validateCustomUsername } from "@jamful/extension-core";
import { PRODUCT_METADATA, type Me } from "@jamful/shared";
import { checkUsername, claimUsername, linkX, recoverWithX, setUsageSharing, signOut } from "../../lib/client";
import { useAccount, useEmailFlow, useSettings } from "../../lib/hooks";
import { Close, Mail, Pencil, XLogo } from "../../components/icons";
import { EmailSheet } from "../../components/email-sheet";
import { HelpHint } from "../../components/hint";
import { Presence } from "../../components/presence";
import { Button, ErrorLine, FIELD, IconButton, Switch } from "../../components/ui";
import { useAction } from "../../components/use-action";
import { cn } from "../../lib/utils";

const ROW = "flex h-[52px] w-full shrink-0 items-center gap-3 rounded-row px-3 text-left text-[15px]";
const OPTION =
  "flex h-[52px] w-full shrink-0 items-center gap-3 rounded-row bg-surface px-3.5 text-left text-[15px] font-medium text-ink";
const LIST =
  "flex min-h-0 grow flex-col overflow-y-auto px-2 pb-3 [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin]";

/** The username the user typed before verifying; kept so a popup that closed mid-way can pick it up again. */
const WANTED_KEY = "jamful:wanted-username";
const readWanted = () => {
  try {
    return localStorage.getItem(WANTED_KEY);
  } catch {
    return null;
  }
};
const writeWanted = (name: string | null) => {
  try {
    if (name) localStorage.setItem(WANTED_KEY, name);
    else localStorage.removeItem(WANTED_KEY);
  } catch {
    /* only costs retyping the name */
  }
};

export function SettingsView({ onSignedOut, onEditUsername }: { onSignedOut: () => void; onEditUsername: () => void }) {
  const account = useAccount();
  const me = account.status === "active" ? account.me : null;
  // Signing out of an account with no email or X would lose it for good, so it is only offered once one is linked.
  const canSignBackIn = me != null && (me.verified.email || me.verified.x_username != null);

  const rule = <div aria-hidden="true" className="mx-3 my-2 h-px shrink-0 bg-rule" />;

  return (
    <div className={LIST}>
      {account.status === "active" ? (
        me ? (
          <div className={cn(ROW, "pr-1")}>
            <span className="grow">Username</span>
            <span className="truncate text-muted">{me.username}</span>
            <IconButton aria-label="Edit username" onClick={onEditUsername} className="text-ink-soft">
              <Pencil />
            </IconButton>
          </div>
        ) : null
      ) : (
        <>
          <div className="flex flex-col gap-2 px-2 pt-1">
            <EmailOption />
            <XOption />
          </div>
          {rule}
        </>
      )}
      <PlayStatsRow />
      {canSignBackIn ? (
        <>
          {rule}
          <SignOutRow onDone={onSignedOut} />
        </>
      ) : null}
    </div>
  );
}

/** Anonymous daily usage reports: on unless switched off here. No account needed. */
function PlayStatsRow() {
  const settings = useSettings();
  const action = useAction();
  return (
    <>
      <div className={cn(ROW, "gap-1")}>
        <span>Share play stats</span>
        <HelpHint label="About play stats">
          We collect anonymized usage data to improve the Jamful experience. For more information, see our{" "}
          <a
            href={`${PRODUCT_METADATA.siteUrl}/privacy`}
            target="_blank"
            rel="noreferrer"
            className="underline underline-offset-2"
          >
            Privacy Policy
          </a>
          .
        </HelpHint>
        <span className="grow" />
        <Switch
          label="Share play stats"
          checked={settings.usageSharing}
          onChange={(next) => void action.run(setUsageSharing(next), "Couldn't save.")}
        />
      </div>
      <ErrorLine>{action.error}</ErrorLine>
    </>
  );
}

const FORMAT = "3–20 characters: a–z, 0–9 and _";

/**
 * The username screen: type a name, Save. Nothing is judged while typing; the
 * name is checked when Save is pressed. An account with no email or X yet then
 * goes to the Verify screen, and the name is claimed right after verifying.
 */
export function UsernameView({ onDone, onVerify }: { onDone: () => void; onVerify: () => void }) {
  const account = useAccount();
  const me = account.status === "active" ? account.me : null;
  const [value, setValue] = useState(() => readWanted() ?? "");
  const [problem, setProblem] = useState<string | null>(null);
  const save = useAction();
  if (!me) return null;

  const submit = async () => {
    const v = validateCustomUsername(value);
    if (!v.ok) return setProblem(v.reason === "reserved" ? "That username isn't available." : `Use ${FORMAT}.`);
    if (v.username === me.username) return onDone();
    setProblem(null);
    const check = await save.run(checkUsername(v.username), "Couldn't check that name.");
    if (!check) return;
    if (!check.available) {
      return setProblem(check.reason === "taken" ? "That username is taken." : "That username isn't available.");
    }
    if (!me.can_customize_username) {
      writeWanted(v.username);
      return onVerify();
    }
    const claimed = await save.run(claimUsername(v.username), "Couldn't save.");
    if (!claimed) return;
    writeWanted(null);
    onDone();
  };

  const error = problem ?? save.error;
  return (
    <form
      className={cn(LIST, "gap-2 px-4 pt-1")}
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <input
        autoFocus
        aria-label="Username"
        placeholder="New username"
        value={value}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={24}
        onChange={(e) => {
          setValue(e.target.value);
          setProblem(null);
          save.clear();
        }}
        className={FIELD}
      />
      {/* One fixed-height line: the format, or what was wrong once Save was pressed. */}
      <p role={error ? "alert" : undefined} className={cn("h-5 px-4 text-[13px]", error ? "text-danger" : "text-muted")}>
        {error ?? FORMAT}
      </p>
      <Button type="submit" variant="amber" disabled={value.trim() === "" || save.pending} className="h-[46px]">
        Save
      </Button>
    </form>
  );
}

/**
 * The Verify screen, reached from Save on the username screen: verify with
 * email (in a sheet) or with X, then the typed name is claimed.
 */
export function VerifyView({ onDone }: { onDone: () => void }) {
  const flow = useEmailFlow();
  const [sheet, setSheet] = useState(() => flow?.purpose === "verify");
  const x = useAction();
  const save = useAction();
  const wanted = readWanted();

  /** After email or X: claim the typed name, unless verifying moved the session to another account. */
  const afterVerified = async (switchedAccount: boolean) => {
    setSheet(false);
    const v = validateCustomUsername(wanted ?? "");
    if (switchedAccount || !v.ok) {
      writeWanted(null);
      return onDone();
    }
    const claimed = await save.run(claimUsername(v.username), "Verified, but the name couldn't be saved.");
    if (!claimed) return;
    writeWanted(null);
    onDone();
  };

  return (
    <div className={cn(LIST, "gap-2 px-4 pt-1")}>
      {wanted ? (
        <p className="pb-1 text-[13px] text-muted">
          To claim <span className="font-semibold text-ink">{wanted}</span>
        </p>
      ) : null}
      <button type="button" className={OPTION} onClick={() => setSheet(true)}>
        <Mail className="shrink-0 text-muted" />
        Verify with email
      </button>
      <button
        type="button"
        className={OPTION}
        disabled={x.pending}
        onClick={() => {
          // Runs in the background; the popup may close while X is open.
          void x.run(linkX(), "Couldn't link X.").then((r) => {
            if (r) void afterVerified(r.switchedAccount);
          });
        }}
      >
        <XLogo className="shrink-0 text-muted" />
        Verify with X
      </button>
      <ErrorLine className="px-0">{x.error ?? save.error}</ErrorLine>

      <Presence show={sheet}>
        {(leaving) => (
          <EmailSheet
            mode="verify"
            leaving={leaving}
            onDone={(r) => void afterVerified(r.switchedAccount)}
            onClose={() => setSheet(false)}
          />
        )}
      </Presence>
    </div>
  );
}

/** Signed out: get back into an account by email. */
function EmailOption() {
  const flow = useEmailFlow();
  const [open, setOpen] = useState(() => flow?.purpose === "recover");
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className={OPTION}>
        <Mail className="shrink-0 text-muted" />
        Sign in with email
      </button>
      <Presence show={open}>
        {(leaving) => <EmailSheet mode="recover" leaving={leaving} onClose={() => setOpen(false)} />}
      </Presence>
    </>
  );
}

/** Signed out: get back into an account through X. */
function XOption() {
  const action = useAction();
  return (
    <>
      <button
        type="button"
        disabled={action.pending}
        onClick={() => {
          // Runs in the background; the popup may close while X is open.
          void action.run(recoverWithX(), "Couldn't sign in with X.");
        }}
        className={OPTION}
      >
        <XLogo className="shrink-0 text-muted" />
        Sign in with X
      </button>
      <ErrorLine className="px-0 pb-1">{action.error}</ErrorLine>
    </>
  );
}

function SignOutRow({ onDone }: { onDone: () => void }) {
  const action = useAction();
  return (
    <>
      <button
        type="button"
        disabled={action.pending}
        onClick={() => {
          void action.run(signOut(), "Couldn't sign out.").then((r) => {
            if (r !== undefined) onDone();
          });
        }}
        className={ROW}
      >
        Sign out
      </button>
      <ErrorLine>{action.error}</ErrorLine>
    </>
  );
}
