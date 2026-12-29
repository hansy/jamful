import { useEffect, useMemo, useState } from "react";
import { SQUAD_MAX, type Me, type UserPreview } from "@jamful/shared";
import type { FriendWithPresence } from "@jamful/extension-core";
import { unpackAvatar } from "@jamful/avatar";
import { SquadRow, type SquadMember } from "@jamful/avatar/react";
import {
  declineSquad,
  goRandom,
  inviteToSquad,
  joinSquad,
  loadMorePeople,
  openAvatar,
  refreshSocial,
  setReady,
  syncSquad,
} from "../../lib/client";
import { useFriends, useOwnAvatar } from "../../lib/hooks";
import type { SquadSnapshot } from "../../lib/state";
import { BottomSheet, Button, Check, Close, Dice, Hint, KeyButton, toastFailure, Toaster } from "../ui";
import type { Go } from "./app";
import { avatarFor, PersonLink } from "./person-link";
import { Rows } from "./rows";
import { showError, showFailure, useWork } from "./work";

/** The bottom of Home: the squad line, and the bar with Random game. */
export function SquadPart({
  me,
  signedIn,
  squad: { squad, invite },
  friends,
  go,
}: {
  me: Me | null;
  signedIn: boolean;
  squad: SquadSnapshot;
  friends: FriendWithPresence[];
  go: Go;
}) {
  const packed = useOwnAvatar();
  const [inviting, setInviting] = useState(false);

  // Whoever came last is on the left, next to those still asked. You are always on the right.
  const people = useMemo(() => {
    if (!packed) return [];
    const others: SquadMember[] = invite
      ? invite.members.map((user) => ({ ...named(user), walking: true }))
      : [
          ...(squad?.members ?? [])
            .filter((m) => m.user.id !== me?.id)
            .map((m) => ({ ...named(m.user), walking: true, faded: m.away, ready: m.ready })),
          ...(squad?.invited ?? []).map((user) => ({ ...named(user), invited: true })),
        ];
    const own = invite ? undefined : squad?.members.find((m) => m.user.id === me?.id);
    const you: SquadMember = {
      id: "you",
      name: "you",
      avatar: unpackAvatar(packed)!,
      walking: true,
      faded: own?.away,
      ready: own?.ready,
      onPress: () => void openAvatar().catch(showError),
      pressLabel: "Avatar studio",
    };
    return [...others.reverse(), you];
  }, [packed, squad, invite, me?.id]);

  const full = !!squad && squad.members.length + squad.invited.length >= SQUAD_MAX;
  const canInvite = !!packed && !invite && !full;
  return (
    <>
      <SquadRow
        people={people}
        onInvite={canInvite ? () => setInviting(true) : undefined}
        hint={(button) => <Hint text="Invite friend to squad">{button}</Hint>}
      />
      <Bar meId={me?.id ?? null} squad={{ squad, invite }} />
      <BottomSheet open={inviting} onClose={() => setInviting(false)} title="Invite friend to squad">
        <p className="mb-4 text-sm leading-5 text-muted">
          Explore games together with your squad. Everyone in the squad will navigate to the same random game.
        </p>
        <InviteList squad={squad} full={full} friends={friends} signedIn={signedIn} onAdd={() => go(signedIn ? "friends" : "sign-up")} />
        <Toaster />
      </BottomSheet>
    </>
  );
}

const named = (user: UserPreview) => ({ id: user.id, name: user.username, avatar: avatarFor(user) });

function Bar({ meId, squad: { squad, invite } }: { meId: string | null; squad: Pick<SquadSnapshot, "squad" | "invite"> }) {
  const [busy, run] = useWork();
  const working = busy("bar");
  const press = (start: () => Promise<unknown>) => void run("bar", start);
  // The invite may be gone by now: look again, rather than leave its buttons there.
  const answer = (start: () => Promise<unknown>) =>
    void run("bar", start, (error) => {
      showError(error);
      void syncSquad().catch(() => undefined);
    });
  const together = !!squad && squad.members.length > 1;
  const ready = together && !!squad.members.find((m) => m.user.id === meId)?.ready;

  return (
    <div className="shrink-0 bg-surface px-4 pt-3.5 pb-4">
      {invite ? (
        <div className="flex gap-2.5">
          <KeyButton tone="grey" className="flex-1" disabled={working} onClick={() => answer(() => declineSquad(invite.squad_id))}>
            Decline
          </KeyButton>
          <KeyButton className="flex-[2]" disabled={working} onClick={() => answer(() => joinSquad(invite.squad_id))}>
            <span className="truncate leading-normal">Join {invite.from.username}</span>
          </KeyButton>
        </div>
      ) : ready ? (
        <KeyButton
          key="bar"
          tone="set"
          className="w-full px-[18px]"
          aria-pressed
          disabled={working}
          onClick={() => press(() => setReady(false))}
        >
          <Check size={18} />
          <span className="flex-1 text-left">Ready</span>
          <span className="font-sans text-base font-medium text-ink-soft">{squad.members.filter((m) => !m.ready).length} more</span>
          <Close />
        </KeyButton>
      ) : (
        <KeyButton
          key="bar"
          className="w-full"
          disabled={working}
          onClick={() => press(together ? () => setReady(true) : squad ? moveAlone : goRandom)}
        >
          <Dice size={22} />
          Random game
        </KeyButton>
      )}
    </div>
  );
}

/** Waiting for the first to join, the squad's game goes where you go, so that they come to the same one. */
const moveAlone = () => setReady(true).catch(goRandom);

function InviteList({
  squad,
  full,
  friends,
  signedIn,
  onAdd,
}: {
  squad: SquadSnapshot["squad"];
  full: boolean;
  friends: FriendWithPresence[];
  signedIn: boolean;
  onAdd: () => void;
}) {
  const { data, error: notLoaded } = useFriends();
  const [busy, run] = useWork();
  // In the order they were in when this opened, so that nobody moves away from under the pointer.
  const [order] = useState(() => new Map(friends.map(({ friend }, i) => [friend.id, i])));
  const others = useMemo(() => {
    const members = new Set<string>(squad?.members.map((m) => m.user.id));
    const place = (row: FriendWithPresence) => order.get(row.friend.id) ?? order.size;
    return friends.filter(({ friend }) => !members.has(friend.id)).sort((a, b) => place(a) - place(b));
  }, [friends, squad, order]);
  const invited = new Set<string>(squad?.invited.map((u) => u.id));

  // Said again when this opens, even if it was closed on Home: they came here for the list.
  const missing = signedIn && !data;
  const failed = missing && notLoaded != null;
  useEffect(() => {
    if (failed) toastFailure("Couldn't load friends.", { label: "Try again", run: () => void refreshSocial().catch(showError) });
  }, [failed]);

  if (missing) return null;
  const ask = (id: string): void =>
    void run(
      id,
      () => inviteToSquad(id),
      (e) => showFailure(e, "Couldn't invite.", () => ask(id)),
    );
  // Nobody to invite: no friends, or all of them are in the squad.
  if (others.length === 0) {
    return (
      <Button variant="amber" size="lg" className="w-full" onClick={onAdd}>
        Add friend
      </Button>
    );
  }
  return (
    // The last row's gap is taken back.
    <div className="-mb-2">
      <Rows
        items={others}
        pitch={52}
        idOf={(row) => row.friend.id}
        onEnd={() => void loadMorePeople("friends").catch(() => undefined)}
      >
        {({ friend }) => (
          <div className="flex h-11 items-center gap-3">
            <PersonLink user={friend} />
            {invited.has(friend.id) ? (
              <span className="px-4 text-sm font-semibold text-muted">Invited</span>
            ) : (
              <Button
                variant="raised"
                aria-label={`Invite ${friend.username}`}
                disabled={full || busy(friend.id)}
                onClick={() => ask(friend.id)}
              >
                Invite
              </Button>
            )}
          </div>
        )}
      </Rows>
    </div>
  );
}
