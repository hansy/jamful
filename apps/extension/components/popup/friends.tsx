import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { readFriendCode, type Me, type UserPreview } from "@jamful/shared";
import { addFriend, findPerson, follow, getFriendCode, note, unfollow } from "../../lib/client";
import { Button, Check, Close, cn, ErrorLine, FIELD, Help, Hint, SectionLabel, toast, toastFailure } from "../ui";
import { PersonLink } from "./person-link";
import { showFailure, showFormFailure, useWork } from "./work";

const WRONG_CODE = "That code doesn't work.";

export function AddFriends({ me }: { me: Me | null }) {
  return (
    <>
      {/* An unused anonymous account can turn out to be gone, and its code with it. */}
      <YourCode key={me?.id} />
      <FriendsCode />
      <FollowSomeone me={me} />
    </>
  );
}

function Section({ label, about, children }: { label: string; about: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={label} className="flex flex-col gap-2">
      <div className="flex h-4 items-center">
        <SectionLabel>{label}</SectionLabel>
        {about}
      </div>
      {children}
    </section>
  );
}

const MEANS = [
  "Can see each other's gameplay status",
  "Can create squads together",
  "Their curated games show up on your Discover page",
];

/** A "?" that says what being friends, or following, gives. */
function About({ label, title, means }: { label: string; title: string; /** Which of `MEANS` are so. */ means: boolean[] }) {
  return (
    <Hint
      stays
      delay={100}
      width={300}
      text={
        <span className="flex flex-col gap-1.5 leading-[18px]">
          <span className="text-sm font-semibold">{title}</span>
          {MEANS.map((text, i) => (
            <span key={text} className={cn("flex gap-2", !means[i] && "text-muted")}>
              <span role="img" aria-label={means[i] ? "Yes:" : "No:"} className={cn("mt-0.5", means[i] ? "text-[#4ade80]" : "text-danger")}>
                {means[i] ? <Check size={14} strokeWidth={3} /> : <Close size={14} strokeWidth={3} />}
              </span>
              {text}
            </span>
          ))}
        </span>
      }
    >
      <button
        type="button"
        aria-label={label}
        className="flex size-7 items-center justify-center rounded-full text-muted hover:text-ink"
      >
        <Help />
      </button>
    </Hint>
  );
}

// ---- Your code --------------------------------------------------------------------

function YourCode() {
  const [mine, setMine] = useState<string | null>(null);
  const [copied, setCopied] = useState(0);
  const [busy, run] = useWork();

  const load = useCallback(async (): Promise<string | null> => {
    const found = await run("load", getFriendCode, (e) => showFailure(e, "Couldn't load your code.", () => void load()));
    if (!found) return null;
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
  const copy = async (): Promise<void> => {
    const code = mine ?? (await load());
    if (!code) return;
    await navigator.clipboard.writeText(code).then(
      () => {
        setCopied((n) => n + 1);
        note("friend_code_copied");
      },
      () => toastFailure("Couldn't copy.", { label: "Try again", run: () => void copy() }),
    );
  };

  return (
    <section aria-label="Your code" className="flex flex-col gap-2.5 rounded-card bg-surface px-4 pt-3.5 pb-4">
      <div>
        <SectionLabel className="px-0!">Your code</SectionLabel>
        <div className="mt-0.5 h-[42px] font-display text-[34px] leading-[42px] font-bold tracking-[0.1em]">
          <span className="select-all">{mine}</span>
        </div>
      </div>
      <Button disabled={busy("load")} onClick={() => void copy()}>
        <span className={copied ? "text-amber" : undefined}>{copied ? "Copied" : "Copy code"}</span>
      </Button>
      <span role="status" className="sr-only">
        {copied ? "Copied" : ""}
      </span>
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
      (e) => still(asked) && showFormFailure(e, setError, "Couldn't add them.", add),
    ).then((result) => {
      if (!result) return;
      if (!result.added) return still(asked) && setError("Already friends.");
      if (still(asked)) change("");
      toast(`Added ${result.friend.username} as a friend.`);
    });
  };

  return (
    <Section label="Friend's code" about={<About label="About friends" title="Friends" means={[true, true, true]} />}>
      <Ask
        label="Friend code"
        value={value}
        onChange={change}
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

function FollowSomeone({ me }: { me: Me | null }) {
  const { value, error, setError, change, still } = useField();
  const [found, setFound] = useState<{ user: UserPreview; followed: boolean } | null>(null);
  const [busy, run] = useWork();

  const find = () => {
    const asked = value;
    setError(null);
    void run(
      "find",
      () => findPerson(asked),
      (e) => still(asked) && showFormFailure(e, setError, "Couldn't search.", find),
    ).then((result) => {
      if (!result || !still(asked)) return;
      if (result.user.id === me?.id) return setError("That's you.");
      setFound({ user: result.user, followed: result.relation.following });
    });
  };
  const setFollowed = (user: UserPreview, followed: boolean) =>
    setFound((now) => (now?.user.id === user.id ? { user, followed } : now));
  const press = ({ user, followed }: { user: UserPreview; followed: boolean }): void =>
    void run(
      "follow",
      async () => {
        await (followed ? unfollow(user.id) : follow(user.username));
        setFollowed(user, !followed);
        toast(followed ? `Unfollowed ${user.username}.` : `Following ${user.username}.`);
      },
      (e) => showFailure(e, followed ? "Couldn't unfollow." : "Couldn't follow.", () => press({ user, followed })),
    );

  return (
    <Section label="Follow someone" about={<About label="About following" title="Followings" means={[false, false, true]} />}>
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
          <PersonLink user={found.user} />
          <Button
            variant={found.followed ? "soft" : "field"}
            aria-pressed={found.followed}
            disabled={busy("follow")}
            onClick={() => press(found)}
          >
            {found.followed ? <Check size={15} /> : null}
            {found.followed ? "Following" : "Follow"}
          </Button>
        </div>
      ) : null}
    </Section>
  );
}
