import { useMemo } from "react";
import type { Me, UserPreview } from "@jamful/shared";
import { matchLike, playUrlForEntry, type FriendWithPresence, type LikeRecord } from "@jamful/extension-core";
import { curate, likeHere, loadMorePeople, openGame, openProfile, refreshSocial, removeFriend, restoreLike, unlike } from "../../lib/client";
import { useFriendsWithPresence, useLikes } from "../../lib/hooks";
import type { Here } from "../../lib/messages";
import type { SquadSnapshot } from "../../lib/state";
import {
  Bookmark,
  Button,
  Cover,
  IconButton,
  Menu,
  MenuItem,
  Person,
  PersonPlus,
  PlayIcon,
  Plus,
  SectionLabel,
  Star,
  toast,
  useConfirm,
  useProblem,
} from "../ui";
import type { Go } from "./app";
import { avatarFor, ProfileLink } from "./person-link";
import { Rows } from "./rows";
import { SquadPart } from "./squad";
import { showFailure, useWork } from "./work";

export function Home({
  ready,
  here,
  me,
  signedIn,
  squad,
  go,
}: {
  /** False until it is known what to show. Until then the middle stays empty. */
  ready: boolean;
  here: Here | null;
  me: Me | null;
  signedIn: boolean;
  squad: SquadSnapshot;
  go: Go;
}) {
  const { rows, problem } = useFriendsWithPresence();
  useProblem("friends", problem, "Couldn't load friends.", refreshSocial);
  const openFriends = () => go(signedIn ? "friends" : "sign-up");
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col">
        {ready ? (
          <>
            {here?.page ? <PageRow here={here} page={here.page} me={me} signedIn={signedIn} go={go} /> : null}
            <Friends friends={rows} squad={squad} onAdd={openFriends} />
          </>
        ) : null}
      </div>
      <SquadPart me={me} signedIn={signedIn} squad={squad} friends={rows} go={go} />
    </>
  );
}

function PageRow({
  here,
  page,
  me,
  signedIn,
  go,
}: {
  here: Here;
  page: NonNullable<Here["page"]>;
  me: Me | null;
  signedIn: boolean;
  go: Go;
}) {
  const likes = useLikes();
  const saved = useMemo(() => matchLike(page.url, likes), [page.url, likes]);
  const [busy, run] = useWork();
  const working = busy("page");
  const title = saved?.title ?? page.title;

  const remove = (id: string): Promise<void> =>
    run("page", () => unlike(id), (e) => showFailure(e, "Couldn't remove.", () => void remove(id))).then((removed) => {
      if (removed) toast("Removed from private list.", { label: "Undo", run: () => void run("page", () => restoreLike(removed)) });
    });
  const save = (): Promise<void> =>
    run("page", () => likeHere(here), (e) => showFailure(e, "Couldn't save.", () => void save())).then((like) => {
      if (like) toast("Saved to private list.", { label: "Undo", run: () => void run("page", () => unlike(like.id)) });
    });
  const star = (like: LikeRecord) => {
    if (!signedIn) return go("sign-up");
    const curated = like.curatedAt == null;
    void run(
      "page",
      () => curate(like.id, curated),
      (e) => showFailure(e, curated ? "Couldn't curate." : "Couldn't remove.", () => star(like)),
    ).then((done) => {
      if (!done) return;
      if (!curated) {
        toast("Removed from your public page.", { label: "Undo", run: () => void run("page", () => curate(like.id, true, like.curatedAt)) });
      } else if (me) {
        toast("Curated to your public page.", { label: "View", run: () => void run("view", () => openProfile(me.username)) });
      }
    });
  };

  return (
    <section
      aria-label={title}
      className="mx-4 mt-1 flex h-16 shrink-0 items-center gap-3 rounded-card bg-surface pr-3 pl-3.5"
    >
      <Cover
        url={page.url}
        title={title}
        cover={saved?.cover ?? page.cover}
        coverId={saved?.coverId}
        iconUrl={saved?.iconUrl ?? page.iconUrl}
        iconSize={20}
        className="size-8 shrink-0 rounded-lg"
      />
      <div className="min-w-0 flex-1">
        <div dir="auto" className="truncate text-left text-[15px] leading-[22px] font-semibold" title={title}>
          {title}
        </div>
        <div className="truncate text-[13px] leading-[19px] text-muted">{hostOf(page.url)}</div>
      </div>
      <div className={saved ? "-mr-0.5 flex shrink-0 gap-1.5" : "flex shrink-0"}>
        {saved ? (
          <IconButton
            key="star"
            size="sm"
            tone="field"
            aria-label="Curated"
            aria-pressed={saved.curatedAt != null}
            data-opens="star"
            disabled={working}
            onClick={() => star(saved)}
          >
            <Star filled={saved.curatedAt != null} />
          </IconButton>
        ) : null}
        <Button
          key="save"
          size="sm"
          variant={saved ? "soft" : "field"}
          className="pr-[15px] pl-3"
          disabled={working}
          onClick={() => (saved ? void remove(saved.id) : void save())}
        >
          {saved ? <Bookmark /> : <Plus />}
          {saved ? "Saved" : "Save"}
        </Button>
      </div>
    </section>
  );
}

const hostOf = (url: string) => new URL(url).host.replace(/^www\./, "");

/** Long enough for a menu to close and give the focus back, so that a sheet can return it too. */
const MENU_CLOSED_MS = 120;
const PITCH = 54;

function Friends({
  friends,
  squad: { squad, invite },
  onAdd,
}: {
  friends: FriendWithPresence[];
  squad: SquadSnapshot;
  onAdd: () => void;
}) {
  const [confirm, confirmNode] = useConfirm();
  const [busy, run] = useWork();
  // Those on the squad line are not listed here as well.
  const others = useMemo(() => {
    const walking = new Set<string>([
      ...(squad?.members.map((m) => m.user.id) ?? []),
      ...(invite ? [invite.from, ...invite.members].map((u: UserPreview) => u.id) : []),
    ]);
    return friends.filter(({ friend }) => !walking.has(friend.id));
  }, [friends, squad, invite]);

  const remove = (user: UserPreview): void =>
    void run(
      user.id,
      async () => {
        await removeFriend(user.id);
        toast(`Removed ${user.username} as a friend.`);
      },
      (e) => showFailure(e, "Couldn't remove.", () => remove(user)),
    );
  const askToRemove = (user: UserPreview) =>
    setTimeout(
      () =>
        confirm({
          title: `Remove ${user.username} as a friend?`,
          action: "Remove",
          run: () => remove(user),
        }),
      MENU_CLOSED_MS,
    );

  return (
    <div className="scroll min-h-0 flex-1 overflow-y-auto pb-2">
      <div>
        <div className="mt-2 flex h-11 items-center pr-2.5 pl-4">
          <SectionLabel>Friends</SectionLabel>
          <IconButton aria-label="Add friend" data-opens="friends" onClick={onAdd} className="ml-auto">
            <PersonPlus />
          </IconButton>
        </div>
        <div className="px-2">
          <Rows
            items={others}
            pitch={PITCH}
            idOf={(row) => row.friend.id}
            onEnd={() => void loadMorePeople("friends").catch(() => undefined)}
          >
            {({ friend, playing }) => (
              <PersonRow user={friend} playing={playing} disabled={busy(friend.id)} onRemove={() => askToRemove(friend)} />
            )}
          </Rows>
        </div>
      </div>
      {confirmNode}
    </div>
  );
}

/** Their avatar has a menu, and their name opens their profile page. */
function PersonRow({
  user,
  playing,
  disabled,
  onRemove,
}: {
  user: UserPreview;
  playing: FriendWithPresence["playing"];
  disabled: boolean;
  onRemove: () => void;
}) {
  const [busy, run] = useWork();
  return (
    <div className="flex h-full items-center gap-3 px-2.5">
      <Menu
        width={150}
        align="start"
        trigger={
          <button type="button" aria-label={`More for ${user.username}`} disabled={disabled} className="shrink-0 rounded-row">
            <Person avatar={avatarFor(user)} playing={!!playing} faded={!playing} />
          </button>
        }
      >
        <MenuItem onSelect={onRemove}>Remove</MenuItem>
      </Menu>
      <ProfileLink user={user} className="h-11">
        {playing ? (
          <span className="min-w-0">
            <span className="block truncate text-[15px] leading-[22px] font-semibold">{user.username}</span>
            <span dir="auto" className="block truncate text-left text-[13px] leading-[19px] text-muted">
              {playing.game.name}
            </span>
          </span>
        ) : (
          <span className="min-w-0 truncate text-[15px] font-medium text-muted">{user.username}</span>
        )}
      </ProfileLink>
      {playing ? (
        <Button
          aria-label={`Play ${playing.game.name}`}
          disabled={busy("play")}
          onClick={() => void run("play", () => openGame(playUrlForEntry(playing), playing.game.name))}
        >
          <PlayIcon />
          Play
        </Button>
      ) : null}
    </div>
  );
}
