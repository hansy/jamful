import { useMemo, type ReactNode } from "react";
import type { Me, UserPreview } from "@jamful/shared";
import { matchLike, playUrlForEntry, type FriendWithPresence, type LikeRecord } from "@jamful/extension-core";
import { curate, likeHere, openGame, openProfile, removeFriend, restoreLike, unfollow, unlike } from "../../lib/client";
import { useFriends, useFriendsWithPresence, useLikes } from "../../lib/hooks";
import type { Here } from "../../lib/messages";
import type { SquadSnapshot } from "../../lib/state";
import {
  Bookmark,
  Button,
  Check,
  Close,
  cn,
  Cover,
  dismissToast,
  ErrorLine,
  Help,
  Hint,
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
} from "../ui";
import type { Go } from "./app";
import { avatarFor, ProfileLink } from "./person-link";
import { Rows } from "./rows";
import { SquadPart } from "./squad";
import { useWork } from "./work";

const NONE: UserPreview[] = [];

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
  const { rows, error } = useFriendsWithPresence();
  const { data } = useFriends();
  const openFriends = () => go(signedIn ? "friends" : "sign-up");
  return (
    <>
      <div className="flex min-h-0 flex-1 flex-col">
        {ready ? (
          <>
            {here?.page ? <PageRow here={here} page={here.page} me={me} signedIn={signedIn} go={go} /> : null}
            <People
              friends={rows}
              following={(signedIn && data?.following) || NONE}
              loaded={!signedIn || data != null}
              error={error}
              squad={squad}
              onAdd={openFriends}
            />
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

  const remove = (id: string) =>
    run("page", () => unlike(id)).then((removed) => {
      if (removed) toast("Removed from private list.", { label: "Undo", run: () => void run("page", () => restoreLike(removed)) });
    });
  const save = () =>
    run("page", () => likeHere(here)).then((like) => {
      if (like) toast("Saved to private list.", { label: "Undo", run: () => void run("page", () => unlike(like.id)) });
    });
  const star = (like: LikeRecord) => {
    if (!signedIn) {
      dismissToast();
      return go("sign-up");
    }
    const curated = like.curatedAt == null;
    void run("page", () => curate(like.id, curated)).then((done) => {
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

function People({
  friends,
  following,
  loaded,
  error,
  squad: { squad, invite },
  onAdd,
}: {
  friends: FriendWithPresence[];
  following: UserPreview[];
  loaded: boolean;
  error: string | null;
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

  const askToRemove = ({ id, username }: UserPreview) =>
    setTimeout(
      () =>
        confirm({
          title: `Remove ${username} as a friend?`,
          action: "Remove",
          run: () =>
            void run(id, async () => {
              await removeFriend(id);
              toast(`Removed ${username} as a friend.`);
            }),
        }),
      MENU_CLOSED_MS,
    );
  const stopFollowing = ({ id, username }: UserPreview) =>
    void run(id, async () => {
      await unfollow(id);
      toast(`Unfollowed ${username}.`);
    });

  return (
    <div className="scroll min-h-0 flex-1 overflow-y-auto pb-2">
      <div>
        <Heading label="Friends" about={[true, true, true]} add={friends.length > 0 ? "Add friend" : null} onAdd={onAdd} />
        <ErrorLine className="mb-2 px-[18px]!">{error}</ErrorLine>
        {loaded && friends.length === 0 ? (
          <Nobody text="No friends added." link="Add friend" onAdd={onAdd} />
        ) : (
          <div className="px-2">
            <Rows items={others} pitch={PITCH} idOf={(row) => row.friend.id}>
              {({ friend, playing }) => (
                <PersonRow
                  user={friend}
                  playing={playing}
                  faded={!playing}
                  action="Remove"
                  disabled={busy(friend.id)}
                  onAction={() => askToRemove(friend)}
                />
              )}
            </Rows>
          </div>
        )}
        <Heading
          label="Following"
          about={[false, false, true]}
          add={following.length > 0 ? "Follow someone" : null}
          onAdd={onAdd}
        />
        {loaded && following.length === 0 ? (
          <Nobody text="Not following anyone." link="Follow someone" onAdd={onAdd} />
        ) : (
          <div className="px-2">
            <Rows items={following} pitch={PITCH} idOf={(user) => user.id}>
              {(user) => (
                <PersonRow user={user} action="Unfollow" disabled={busy(user.id)} onAction={() => stopFollowing(user)} />
              )}
            </Rows>
          </div>
        )}
      </div>
      {confirmNode}
    </div>
  );
}

const MEANS = [
  "Can see each other's gameplay status",
  "Can create squads together",
  "Their curated games show up on your Discover page",
];

function Heading({
  label,
  about,
  add,
  onAdd,
}: {
  label: string;
  /** Which of `MEANS` are so. */
  about: boolean[];
  /** Name of the button on the right. Null: without one. */
  add: string | null;
  onAdd: () => void;
}) {
  return (
    <div className="mt-1 flex h-11 items-center pr-2.5 pl-4 first:mt-2">
      <SectionLabel>{label}</SectionLabel>
      <Hint
        stays
        side="bottom"
        delay={100}
        width={300}
        text={
          <span className="flex flex-col gap-1.5 leading-[18px]">
            {MEANS.map((text, i) => (
              <span key={text} className={cn("flex gap-2", !about[i] && "text-muted")}>
                <span role="img" aria-label={about[i] ? "Yes:" : "No:"} className={cn("mt-0.5", about[i] ? "text-[#4ade80]" : "text-danger")}>
                  {about[i] ? <Check size={14} strokeWidth={3} /> : <Close size={14} strokeWidth={3} />}
                </span>
                {text}
              </span>
            ))}
          </span>
        }
      >
        <button
          type="button"
          aria-label={`About ${label.toLowerCase()}`}
          className="flex size-7 items-center justify-center rounded-full text-muted hover:text-ink"
        >
          <Help />
        </button>
      </Hint>
      {add ? (
        <IconButton aria-label={add} data-opens={label} onClick={onAdd} className="ml-auto">
          <PersonPlus />
        </IconButton>
      ) : null}
    </div>
  );
}

function Nobody({ text, link, onAdd }: { text: string; link: string; onAdd: () => void }) {
  return (
    <p className="-mt-1 px-[18px] pb-1.5 text-sm leading-5 text-ink-soft">
      {text}{" "}
      <button type="button" data-opens={link} onClick={onAdd} className="rounded-sm font-semibold text-amber">
        {link}
      </button>
    </p>
  );
}

/** Their avatar has a menu, and their name opens their profile page. */
function PersonRow({
  user,
  playing,
  faded,
  action,
  disabled,
  onAction,
}: {
  user: UserPreview;
  playing?: FriendWithPresence["playing"];
  faded?: boolean;
  action: ReactNode;
  disabled: boolean;
  onAction: () => void;
}) {
  const [busy, run] = useWork();
  return (
    <div className="flex h-full items-center gap-3 px-2.5">
      <Menu
        width={150}
        align="start"
        trigger={
          <button type="button" aria-label={`More for ${user.username}`} disabled={disabled} className="shrink-0 rounded-row">
            <Person avatar={avatarFor(user)} playing={!!playing} faded={faded} />
          </button>
        }
      >
        <MenuItem onSelect={onAction}>{action}</MenuItem>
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
          <span className={cn("min-w-0 truncate text-[15px] font-medium", faded && "text-muted")}>{user.username}</span>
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
