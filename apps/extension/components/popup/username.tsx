import { useEffect, useRef, useState } from "react";
import { validateCustomUsername, type UsernameValidation } from "@jamful/extension-core";
import { USERNAME_MAX_LENGTH, usernameFrom, type Me } from "@jamful/shared";
import { checkUsername, claimUsername } from "../../lib/client";
import { errorCodeOf, messageForErrorCode } from "../../lib/user-facing-errors";
import { Button, cn, ErrorLine, FIELD } from "../ui";
import { showFormFailure, useWork } from "./work";

const CHECK_AFTER_MS = 300;
const TAKEN = "Username taken.";
const HYPHEN = "It can't start or end with a hyphen.";
const TAKEN_CODES = ["username_taken", "username_reserved"];

/** The name someone has now, or for a new account the one from X or Bluesky, which was not free or does not fit. */
function firstName(me: Me): string {
  if (!me.username_is_generated) return me.username;
  const { bluesky, x_username } = me.verified;
  const name = bluesky && !bluesky.startsWith("did:") ? bluesky : x_username;
  return usernameFrom(name ?? "").slice(0, USERNAME_MAX_LENGTH).replace(/-+$/, "");
}

const messageFor = (name: UsernameValidation) =>
  !name.ok && name.reason === "hyphen_at_end" ? HYPHEN : messageForErrorCode("username_invalid");

export function Username({ me, onDone }: { me: Me; onDone: () => void }) {
  const [name, setName] = useState(() => firstName(me));
  const [checked, setChecked] = useState<{ name: string; available: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, run] = useWork();
  const input = useRef<HTMLInputElement>(null);

  const own = !me.username_is_generated && name.trim() === me.username.toLowerCase();
  const valid = validateCustomUsername(name);
  const free = valid.ok && !own ? valid.username : null;
  const status = checked?.name === free ? checked : null;

  useEffect(() => {
    if (!free) return;
    let live = true;
    const timer = setTimeout(() => {
      // Without an answer it can still be saved: the server checks again then.
      checkUsername(free).then(
        ({ available }) => live && setChecked({ name: free, available }),
        () => undefined,
      );
    }, CHECK_AFTER_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [free]);

  // Too short, or a hyphen just typed, is not wrong yet while typing; that is said on Save.
  const typing =
    !valid.ok &&
    (["empty", "too_short"].includes(valid.reason) ||
      (valid.reason === "hyphen_at_end" && !/^@?-/.test(name.trim())));
  const invalid = messageFor(valid);
  const problem = valid.ok || typing ? null : valid.reason;
  const later = free ? me.username_change_available_at : null;
  const message =
    error ??
    (later ? `You can change it on ${new Date(later).toLocaleDateString(undefined, { day: "numeric", month: "long" })}.` : null) ??
    (problem === "reserved" || status?.available === false
      ? TAKEN
      : problem
        ? invalid
        : null);

  const save = (username: string) =>
    void run(
      "save",
      () => claimUsername(username),
      (failure) =>
        TAKEN_CODES.includes(errorCodeOf(failure))
          ? setError(TAKEN)
          : showFormFailure(failure, setError, "Couldn't save.", () => save(username)),
    ).then((saved) => saved && onDone());

  return (
    <form
      className="flex flex-col gap-2.5"
      onSubmit={(e) => {
        e.preventDefault();
        if (message || own) return;
        if (!free) {
          if (name.trim()) setError(invalid);
          return input.current?.focus();
        }
        save(free);
      }}
    >
      <input
        ref={input}
        autoFocus
        aria-label="Username"
        aria-invalid={!!message}
        placeholder="Username"
        value={name}
        autoComplete="off"
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        onChange={(e) => {
          setName(e.target.value.toLowerCase());
          setError(null);
        }}
        className={cn(FIELD, "shrink-0")}
      />
      {message ? (
        <ErrorLine>{message}</ErrorLine>
      ) : status?.available ? (
        <p role="status" className="px-4 text-[13px] leading-4 text-live">
          Username available.
        </p>
      ) : null}
      <Button type="submit" size="lg" variant="amber" disabled={!!message || own || busy("save")}>
        Save
      </Button>
    </form>
  );
}
