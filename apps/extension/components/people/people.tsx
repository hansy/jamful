/** One tab of People: your friends, or who you follow, to look through and take people off. */
import { useCallback, useEffect, useMemo, useState } from "react";
import { normalizeUsernameInput } from "@jamful/extension-core";
import type { UserPreview } from "@jamful/shared";
import { loadMorePeople, openAddFriends, openSignUp, removeFriend, searchPeople, unfollow } from "../../lib/client";
import { useAccount, useFeed, useFreshPeople, useFriends, useStoreLoaded } from "../../lib/hooks";
import type { PeopleList, PeoplePage } from "../../lib/state";
import { accountStore, friendsStore } from "../../lib/stores";
import { Empty, NoMatches } from "../games/empty";
import { useFocusRequest } from "../games/focus";
import { Grid } from "../games/grid";
import { Search, Tabs } from "../games/toolbar";
import { avatarFor, ProfileLink } from "../popup/person-link";
import { showError, showFailure, useWork } from "../popup/work";
import { Button, Logo, Person, toast, useConfirm } from "../ui";

const TABS: { id: PeopleList; label: string }[] = [
  { id: "friends", label: "Friends" },
  { id: "following", label: "Following" },
];

const NOBODY = {
  friends: {
    title: "No friends added",
    text: "You can see when friends are playing and squad up with them. Games they curate show up in Discover.",
    action: "Add friend",
  },
  following: {
    title: "Not following anyone",
    text: "Games curated by people you follow show up in Discover.",
    action: "Follow someone",
  },
};

const TYPING_MS = 200;
/** A closing sheet has let go of the focus by then. */
const SHEET_CLOSED_MS = 200;
const keyOf = (user: UserPreview) => user.id;

/** Those on the list with `words` in their username. The server looks when not all of them are here yet. */
function useFound(list: PeopleList, words: string, active: boolean) {
  const { data, fetchedAt } = useFriends();
  const all = data?.[list];
  const here = useMemo(
    () => (words ? all?.filter((user) => user.username.toLowerCase().includes(words)) : all) ?? [],
    [all, words],
  );
  const asks = active && words !== "" && data?.next[list] != null;
  const [answer, setAnswer] = useState<(PeoplePage & { words: string }) | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (!asks) return setAnswer(null);
    let live = true;
    const timer = setTimeout(() => {
      searchPeople(list, words).then(
        (page) => live && setAnswer({ ...page, words }),
        (error) => {
          if (!live) return;
          setFailed(true);
          showError(error);
        },
      );
    }, TYPING_MS);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [asks, list, words, fetchedAt]);

  const found = asks && answer?.words === words ? answer : null;
  const more = () => {
    if (!asks) return void loadMorePeople(list).catch(() => undefined);
    const after = found?.next;
    if (!after) return;
    void searchPeople(list, words, after).then(
      (page) =>
        setAnswer((was) =>
          was?.words === words && was.next === after ? { words, people: [...was.people, ...page.people], next: page.next } : was,
        ),
      () => undefined,
    );
  };
  const drop = useCallback(
    (id: string) => setAnswer((was) => was && { ...was, people: was.people.filter((user) => user.id !== id) }),
    [],
  );
  return {
    /** Nobody is on the list at all. */
    nobody: data != null && all?.length === 0,
    loaded: data != null,
    // What is here already shows while the server looks.
    people: found?.people ?? here,
    waiting: asks && !found && !failed,
    failed,
    more,
    drop,
  };
}

export function People({ list, onTab, hidden }: { list: PeopleList; onTab: (tab: PeopleList) => void; hidden: boolean }) {
  const signedIn = useAccount().status === "active";
  const active = signedIn && !hidden;
  const read = [useStoreLoaded(accountStore), useStoreLoaded(friendsStore)].every(Boolean);
  const offline = useFreshPeople(active);
  const { feed } = useFeed();
  const [query, setQuery] = useState("");
  const { nobody, loaded, people, waiting, failed, more, drop } = useFound(list, normalizeUsernameInput(query).slice(0, 64), active);
  const [busy, run] = useWork();
  const [confirm, confirmNode] = useConfirm();
  const [focus, setFocus] = useFocusRequest();
  // As in the popup, nobody is shown as playing while that can't be known.
  const playing = useMemo(
    () => new Set(list === "friends" && !offline ? feed?.entries.map((entry) => entry.friend.id) : []),
    [list, offline, feed],
  );

  if (hidden) return null;

  const takeOff = (user: UserPreview) => {
    const { id, username } = user;
    const at = people.findIndex((other) => other.id === id);
    const next = people[at + 1] ?? people[at - 1];
    const start = async () => {
      await (list === "friends" ? removeFriend(id) : unfollow(id));
      drop(id);
      toast(list === "friends" ? `Removed ${username} as a friend.` : `Unfollowed ${username}.`);
      // The button that was pressed is gone, so go on from the one now in its place.
      setTimeout(() => {
        if (next && document.activeElement === document.body) setFocus({ key: next.id, act: "remove" });
      }, SHEET_CLOSED_MS);
    };
    void run(id, start, (e) => showFailure(e, list === "friends" ? "Couldn't remove." : "Couldn't unfollow.", () => takeOff(user)));
  };
  const press = (user: UserPreview) =>
    list === "friends"
      ? confirm({ title: `Remove ${user.username} as a friend?`, action: "Remove", run: () => takeOff(user) })
      : takeOff(user);

  const { title, text, action } = NOBODY[list];
  return (
    <>
      <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3">
        <Tabs label="People" tabs={TABS} tab={list} onTab={onTab} />
        <Search query={query} onQuery={setQuery} className="w-full sm:w-[280px]" />
      </div>
      {!read ? null : !signedIn || nobody ? (
        <Empty title={title} text={text}>
          <Button variant="amber" size="lg" onClick={() => void (signedIn ? openAddFriends() : openSignUp()).catch(showError)}>
            {action}
          </Button>
        </Empty>
      ) : !loaded ? (
        offline ? <Empty icon={<Logo size={64} />} title="No connection" /> : null
      ) : (
        <>
          {people.length === 0 && !waiting && !failed ? <NoMatches /> : null}
          <Grid items={people} keyOf={keyOf} min={320} narrowMin={260} height={76} gap={14} label={TABS.find((t) => t.id === list)!.label} keep={focus?.key} onEnd={more}>
            {(user) => (
              <div className="flex h-full items-center gap-3.5 rounded-card bg-surface px-3.5">
                <ProfileLink user={user} className="h-12 gap-3.5">
                  <Person avatar={avatarFor(user)} size={48} playing={playing.has(user.id)} card />
                  <span className="min-w-0 truncate text-base font-semibold">{user.username}</span>
                </ProfileLink>
                <Button
                  size="sm"
                  data-act="remove"
                  aria-label={`${list === "friends" ? "Remove" : "Unfollow"} ${user.username}`}
                  disabled={busy(user.id)}
                  onClick={() => press(user)}
                >
                  {list === "friends" ? "Remove" : "Unfollow"}
                </Button>
              </div>
            )}
          </Grid>
        </>
      )}
      {confirmNode}
    </>
  );
}
