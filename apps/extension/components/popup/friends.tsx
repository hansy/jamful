import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { readFriendCode, type Me, type UserPreview } from "@jamful/shared";
import { addFriend, findPerson, follow, getFriendCode, unfollow } from "../../lib/client";
import { useFriends, useFriendsWithPresence } from "../../lib/hooks";
import type { People } from "../../lib/state";
import { userFriendlyError } from "../../lib/user-facing-errors";
import { Button, Check, cn, ErrorLine, FIELD, SectionLabel, toast } from "../ui";
import { PersonLink } from "./person-link";
import { useWork } from "./work";

const WRONG_CODE = "That code doesn't work.";

export function AddFriends({ me }: { me: Me | null }) {
  const { data } = useFriends();
  useFriendsWithPresence(true); // so that who is found here is shown as followed when they are
  return (
    <>
      <YourCode />
      <FriendsCode />
      <FollowSomeone me={me} data={data} />
    </>
  );
}

function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <section aria-label={label} className="flex flex-col gap-2">
      <SectionLabel>{label}</SectionLabel>
      {children}
    </section>
  );
}

// ---- Your code --------------------------------------------------------------------

function YourCode() {
  const [mine, setMine] = useState<{ code: string; url: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(0);
  const [busy, run] = useWork();

  const load = useCallback(async () => {
    const found = await run("load", getFriendCode, (e) => setError(userFriendlyError(e, "Couldn't load your code. Try again.")));
    if (!found) return null;
    setError(null);
    setMine(found);
    return found;
  }, [run]);
  useEffect(() => void load(), [load]);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(0), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  // Without a code yet, pressing it asks for one again.
  const copy = async () => {
    const link = (mine ?? (await load()))?.url;
    if (!link) return;
    await navigator.clipboard.writeText(link).then(
      () => setCopied((n) => n + 1),
      () => setError("Couldn't copy. Try again."),
    );
  };

  return (
    <section aria-label="Your code" className="flex flex-col gap-2.5 rounded-card bg-surface px-4 pt-3.5 pb-4">
      <div>
        <SectionLabel className="px-0!">Your code</SectionLabel>
        <div className="mt-0.5 h-[42px] font-display text-[34px] leading-[42px] font-bold tracking-[0.1em]">
          <span className="select-all">{mine?.code}</span>
        </div>
      </div>
      <Button disabled={busy("load")} onClick={() => void copy()}>
        <span className={copied ? "text-amber" : undefined}>{copied ? "Copied" : "Copy link"}</span>
      </Button>
      <span role="status" className="sr-only">
        {copied ? "Copied" : ""}
      </span>
      <ErrorLine className="px-0.5!">{error}</ErrorLine>
    </section>
  );
}

// ---- A field with a button --------------------------------------------------------

function Ask({
  label,
  value,
  onChange,
  error,
  action,
  amber,
  busy,
  onSubmit,
  className,
}: {
  label: string;
  value: string;
  onChange: (next: string) => void;
  error: string | null;
  action: string;
  amber?: boolean;
  busy: boolean;
  onSubmit: () => void;
  className?: string;
}) {
  const input = useRef<HTMLInputElement>(null);
  return (
    <>
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          if (value.trim()) onSubmit();
          else input.current?.focus();
        }}
      >
        <input
          ref={input}
          aria-label={label}
          aria-invalid={!!error}
          placeholder={label}
          value={value}
          autoComplete="off"
          autoCapitalize="off"
          autoCorrect="off"
          spellCheck={false}
          onChange={(e) => onChange(e.target.value)}
          className={cn(FIELD, className)}
        />
        <Button type="submit" variant={amber ? "amber" : "field"} size="lg" disabled={busy}>
          {action}
        </Button>
      </form>
      <ErrorLine>{error}</ErrorLine>
    </>
  );
}

/**
 * What is in a field, and what was wrong with it. `asked` drops an answer that comes after the
 * field was changed.
 */
function useField() {
  const [value, setValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const current = useRef("");
  const change = useCallback((next: string) => {
    current.current = next;
    setValue(next);
    setError(null);
  }, []);
  const still = useCallback((asked: string) => current.current === asked, []);
  return { value, error, setError, change, still };
}

// ---- A friend's code --------------------------------------------------------------

function FriendsCode() {
  const { value, error, setError, change, still } = useField();
  const [busy, run] = useWork();

  const add = () => {
    const asked = value;
    const code = readFriendCode(asked);
    if (!code) return setError(WRONG_CODE);
    setError(null);
    void run(
      "add",
      () => addFriend(code),
      (e) => still(asked) && setError(userFriendlyError(e, "Couldn't add them. Try again.")),
    ).then((result) => {
      if (!result) return;
      if (!result.added) return still(asked) && setError("Already friends.");
      if (still(asked)) change("");
      toast(`Added ${result.friend.username} as a friend.`);
    });
  };

  return (
    <Section label="Friend's code">
      <Ask
        label="Code"
        value={value}
        // A pasted link becomes the code in it.
        onChange={(next) => change(readFriendCode(next) ?? next)}
        error={error}
        action="Add"
        amber
        busy={busy("add")}
        onSubmit={add}
        className="not-placeholder-shown:font-semibold not-placeholder-shown:tracking-[0.1em] not-placeholder-shown:uppercase"
      />
    </Section>
  );
}

// ---- Someone to follow --------------------------------------------------------------

function FollowSomeone({ me, data }: { me: Me | null; data: People | null }) {
  const { value, error, setError, change, still } = useField();
  const [found, setFound] = useState<UserPreview | null>(null);
  const [busy, run] = useWork();

  const find = () => {
    const asked = value;
    setError(null);
    void run(
      "find",
      () => findPerson(asked),
      (e) => still(asked) && setError(userFriendlyError(e, "Couldn't search. Try again.")),
    ).then((result) => {
      if (!result || !still(asked)) return;
      if (result.user.id === me?.id) return setError("That's you.");
      setFound(result.user);
    });
  };
  const followed = !!found && !!data?.following.some((u) => u.id === found.id);

  return (
    <Section label="Follow someone">
      <Ask
        label="Username"
        value={value}
        onChange={(next) => {
          setFound(null);
          change(next);
        }}
        error={error}
        action="Find"
        busy={busy("find")}
        onSubmit={find}
      />
      {found ? (
        <div className="mt-1 flex h-11 items-center gap-3">
          <PersonLink user={found} />
          <Button
            variant={followed ? "soft" : "field"}
            aria-pressed={followed}
            disabled={busy("follow")}
            onClick={() =>
              void run("follow", async () => {
                if (followed) {
                  await unfollow(found.id);
                  return toast(`Unfollowed ${found.username}.`);
                }
                await follow(found.username);
                toast(`Following ${found.username}.`);
              })
            }
          >
            {followed ? <Check size={15} /> : null}
            {followed ? "Following" : "Follow"}
          </Button>
        </div>
      ) : null}
    </Section>
  );
}
