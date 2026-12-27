/**
 * Someone's profile: `/<username>`, and `/add/<code>`, which is the same page with Accept. The page
 * is read from the public API; what you are to them, and every button, goes through the extension.
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { useNavigate } from "@tanstack/react-router";
import type { ExternalAddFriendResponse, ProfileResponse, Relation, UserPreview } from "@jamful/shared";

import { GameGrid, PlayingCard } from "#/components/games";
import { Notice, Page, StoreButton } from "#/components/layout";
import { Person } from "#/components/person";
import { Button, CheckIcon, StarIcon, toast, useBusy } from "#/components/ui";
import { fetchCodeOwner, fetchProfile } from "#/lib/api";
import { useListing, useNarrow } from "#/lib/device";
import { send, useExtension, type ExtensionState, type RelationReply } from "#/lib/extension";

/** `user` is all an invite shows when the profile can't be read; `followers` is null then. */
type Profile = { user: UserPreview; followers: number | null; games: ProfileResponse["games"] };
type Load = { status: "loading" } | { status: "not_found" } | { status: "error" } | { status: "ok"; profile: Profile };

async function loadProfile(username: string, signal: AbortSignal): Promise<Load> {
  const result = await fetchProfile(username, signal);
  return result.status === "ok" ? { status: "ok", profile: result.data } : { status: result.status };
}

async function loadInvite(code: string, signal: AbortSignal): Promise<Load> {
  const found = await fetchCodeOwner(code, signal);
  if (found.status !== "ok") return { status: found.status };
  const { owner } = found.data;
  const profile = await fetchProfile(owner.username, signal);
  return {
    status: "ok",
    profile: profile.status === "ok" ? profile.data : { user: owner, followers: null, games: [] },
  };
}

function useProfile(load: (signal: AbortSignal) => Promise<Load>, key: string) {
  const [state, setState] = useState<{ key: string; load: Load }>({ key, load: { status: "loading" } });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setState({ key, load: { status: "loading" } });
    void load(controller.signal).then((result) => {
      if (!controller.signal.aborted) setState({ key, load: result });
    });
    return () => controller.abort();
  }, [key, attempt]);
  return {
    load: state.key === key ? state.load : ({ status: "loading" } as const),
    retry: () => setAttempt((n) => n + 1),
  };
}

const ERRORS: Record<string, string> = {
  rate_limited: "Too many tries. Try again later.",
  too_many_follows: "You can't follow more people.",
};
const failed = (code?: string) => toast((code && ERRORS[code]) || "Something went wrong. Try again.");

const signUp = () => void send({ type: "jamful:sign-up" });

/** `undefined` while asking, null when the extension could not say. Asked again on coming back. */
function useRelation(extension: ExtensionState, username: string | undefined) {
  const [state, setState] = useState<{ username?: string; relation?: Relation | null }>({});
  /** Bumped by every change, so an older answer can't undo it. */
  const turn = useRef(0);
  const set = useCallback(
    (relation: Relation | null) => {
      turn.current++;
      setState({ username, relation });
    },
    [username],
  );
  const refresh = useCallback(async () => {
    if (extension !== "here" || !username) return;
    const asked = turn.current;
    const reply = await send<Extract<RelationReply, { ok: true }>>({ type: "jamful:relation", username });
    if (asked !== turn.current) return;
    if (reply?.ok && reply.relation) set(reply.relation);
    // An earlier answer is better than none.
    else setState((old) => (old.username === username && old.relation ? old : { username, relation: null }));
  }, [extension, username, set]);
  useEffect(() => {
    void refresh();
    const again = () => void (document.visibilityState === "visible" && refresh());
    window.addEventListener("focus", again);
    document.addEventListener("visibilitychange", again);
    return () => {
      window.removeEventListener("focus", again);
      document.removeEventListener("visibilitychange", again);
    };
  }, [refresh]);
  return { relation: state.username === username ? state.relation : undefined, set, refresh };
}

export function ProfilePage({ username }: { username: string }) {
  const navigate = useNavigate();
  const { load, retry } = useProfile((signal) => loadProfile(username, signal), username.toLowerCase());
  const canonical = load.status === "ok" ? load.profile.user.username : undefined;

  useEffect(() => {
    if (canonical && canonical !== username && canonical.toLowerCase() === username.toLowerCase()) {
      void navigate({ to: "/$username", params: { username: canonical }, replace: true, hash: true, search: true });
    }
  }, [canonical, username]);

  return <Profile load={load} retry={retry} missing="No one by that name" />;
}

export function InvitePage({ code }: { code: string }) {
  const { load, retry } = useProfile((signal) => loadInvite(code, signal), code);
  return <Profile load={load} retry={retry} missing={BROKEN_INVITE} invite={code} />;
}

export const BROKEN_INVITE = "This link doesn't work";

function Profile({
  load,
  retry,
  missing,
  invite,
}: {
  load: Load;
  retry: () => void;
  missing: string;
  invite?: string;
}) {
  const extension = useExtension();
  const profile = load.status === "ok" ? load.profile : null;
  const { relation, set, refresh } = useRelation(extension, profile?.user.username);
  const narrow = useNarrow();
  const [busy, run] = useBusy();
  /** Followers gained or lost here, since the page was read. */
  const [gained, setGained] = useState(0);
  const [gone, setGone] = useState(false);

  if (load.status === "not_found" || gone) {
    return (
      <Page>
        <Notice title={gone ? BROKEN_INVITE : missing} />
      </Page>
    );
  }
  if (load.status === "error") {
    return (
      <Page>
        <Notice title="Couldn't load">
          <Button onClick={retry}>Try again</Button>
        </Notice>
      </Page>
    );
  }
  if (!profile) return <Loading />;

  const { user, games } = profile;
  const name = user.username;
  const friend = !!relation?.friend;
  const self = !!relation?.self;
  const playing = friend ? relation!.playing : null;

  function follow(before: Relation) {
    if (!before.signed_up) return signUp();
    const next = !before.following;
    void run(async () => {
      // Shown at once, and taken back if it did not happen.
      set({ ...before, following: next });
      setGained((n) => n + (next ? 1 : -1));
      const reply = await send<Extract<RelationReply, { ok: true }>>({ type: "jamful:follow", username: name, follow: next });
      const after = reply?.ok ? reply.relation : null;
      set(after ?? before);
      if (after) toast(next ? `Following ${name}.` : `Unfollowed ${name}.`);
      else {
        const error = reply && !reply.ok ? reply.error : undefined;
        if (error === "no_account") signUp();
        else failed(error);
      }
      const settled = (after ?? before).following;
      setGained((n) => n + Number(settled) - Number(next));
    });
  }

  function accept(code: string) {
    void run(async () => {
      const reply = await send<Extract<ExternalAddFriendResponse, { ok: true }>>({ type: "jamful:add-friend", code });
      if (reply?.ok) {
        toast(`Added ${name} as a friend.`);
        const base = relation ?? { signed_up: true, self: false, following: false, playing: null };
        set({ ...base, signed_up: true, friend: true });
        return refresh();
      }
      const error = reply?.error;
      // The extension keeps the code and uses it once they are in.
      if (error === "no_account") signUp();
      else if (error === "cannot_add_self" && relation) set({ ...relation, self: true });
      else if (error === "friend_code_not_found") setGone(true);
      else failed(error);
    });
  }

  let actions: ReactNode = null;
  if (extension === "absent") actions = <Install />;
  else if (extension === "here" && relation !== undefined) {
    if (self) actions = <CopyLink path={invite ? `/add/${invite}` : `/${name}`} />;
    else if (friend) actions = null;
    else if (invite) {
      actions = (
        <Button variant="amber" disabled={busy} onClick={() => accept(invite)}>
          Accept
        </Button>
      );
    } else if (relation) {
      actions = (
        <Button variant={relation.following ? "soft" : "amber"} aria-pressed={relation.following} onClick={() => follow(relation)}>
          {relation.following ? <CheckIcon /> : null}
          {relation.following ? "Following" : "Follow"}
        </Button>
      );
    }
  }

  const followers = profile.followers === null ? null : Math.max(0, profile.followers + gained);
  const about = [
    self && invite ? "Your invite link" : friend ? "Friend" : invite ? "Friend invite" : null,
    followers === null ? null : `${followers.toLocaleString("en-US")} ${followers === 1 ? "follower" : "followers"}`,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <Page>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <div className="flex min-w-0 flex-[1_1_16rem] items-center gap-3.5 sm:gap-5">
          <Person user={user} size={narrow ? 60 : 72} playing={!!playing} />
          <div className="min-w-0">
            <h1 className="font-display text-[26px] leading-8 font-bold wrap-anywhere sm:text-[30px] sm:leading-9">{name}</h1>
            <div className="text-sm leading-5 text-muted">{about}</div>
          </div>
        </div>
        {/* Its height is kept while the extension answers, so nothing moves. */}
        {extension === "absent" && narrow ? (
          <Install row />
        ) : (
          <div className="ml-auto flex min-h-11 flex-wrap items-center justify-end gap-x-3 gap-y-2 sm:gap-x-5">{actions}</div>
        )}
      </div>

      {playing ? <PlayingCard game={playing} /> : null}

      {games.length ? (
        <>
          <h2 className="-mb-0 font-display text-lg leading-6 font-bold sm:-mb-2 sm:text-xl sm:leading-[26px]">Curated</h2>
          <GameGrid games={games} extension={extension} />
        </>
      ) : self && !invite ? (
        <div className="flex flex-col items-center gap-5 pt-20 text-center">
          <span className="flex size-16 items-center justify-center rounded-full bg-surface text-muted">
            <StarIcon />
          </span>
          <div className="font-display text-[22px] leading-7 font-bold">Nothing curated yet</div>
          <Button variant="amber" className="h-12! text-[15px]!" onClick={() => void send({ type: "jamful:open-games" })}>
            Pick games
          </Button>
        </div>
      ) : profile.followers === null ? null : (
        <p className="pt-20 text-center text-[15px] text-muted">Nothing here yet</p>
      )}

    </Page>
  );
}

/** Add to Chrome. Once pressed, coming back reloads, since an installed extension needs a fresh page. */
function Install({ row }: { row?: boolean }) {
  const listing = useListing();
  const [pressed, setPressed] = useState(false);
  useEffect(() => {
    if (!pressed) return;
    const reload = () => window.location.reload();
    window.addEventListener("focus", reload);
    return () => window.removeEventListener("focus", reload);
  }, [pressed]);
  if (!listing) return null;
  const button = <StoreButton listing={listing} onPress={() => setTimeout(() => setPressed(true), 500)} />;
  return row ? <div className="ml-auto">{button}</div> : button;
}

function CopyLink({ path }: { path: string }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);
  return (
    <Button
      onClick={() =>
        void navigator.clipboard.writeText(window.location.origin + path).then(
          () => setCopied(true),
          () => toast("Couldn't copy. Try again."),
        )
      }
    >
      {copied ? "Copied" : "Copy link"}
    </Button>
  );
}

const BONE = "animate-pulse bg-surface";

function Loading() {
  return (
    <Page>
      <div role="status" aria-label="Loading" className="flex flex-col gap-[18px] sm:gap-7">
        <div className="flex items-center gap-3.5 sm:gap-5">
          <span className={`${BONE} size-[60px] rounded-full sm:size-[72px]`} />
          <span className={`${BONE} h-8 w-40 rounded-full`} />
        </div>
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2 sm:gap-6 md:grid-cols-3">
          {[0, 1, 2].map((i) => (
            <span key={i} className={`${BONE} aspect-[16/10] rounded-card`} />
          ))}
        </div>
      </div>
    </Page>
  );
}
