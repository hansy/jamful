import { useEffect, useRef, useState } from "react";
import { playUrlForEntry, validateLookupUsername } from "@jamful/extension-core";
import {
  acceptFriendRequest,
  cancelFriendRequest,
  declineFriendRequest,
  getMyInvite,
  openGame,
  removeFriend,
  sendFriendRequest,
} from "../../lib/client";
import { useAccount, useFriends, useFriendsWithPresence, useMuted } from "../../lib/hooks";
import { Character } from "../character";
import { useConfirm } from "../sheet";
import { ErrorLine } from "../ui";
import { useAction } from "../use-action";

export function Friends({ onSignUp }: { onSignUp: () => void }) {
  if (useAccount().status !== "active") {
    return (
      <button type="button" className="btn solid" onClick={onSignUp}>
        Sign up
      </button>
    );
  }
  return <SignedIn />;
}

function SignedIn() {
  const friends = useFriends();
  const { rows, error } = useFriendsWithPresence(true);
  const muted = useMuted();
  const incoming = (friends.data?.incoming ?? []).filter((r) => !muted.some((m) => m.id === r.user.id));
  const outgoing = friends.data?.outgoing ?? [];
  const [confirm, confirmNode] = useConfirm();
  const action = useAction();
  const act = (p: Promise<unknown>, fallback: string) => void action.run(p, fallback);

  return (
    <>
      <AddByName />
      <InviteLink />
      <ErrorLine>{action.error ?? error}</ErrorLine>

      {incoming.length > 0 ? (
        <section aria-label="Requests">
          <h2>Requests</h2>
          {incoming.map(({ user }) => (
            <div key={user.id} className="row">
              <Character seed={user.username} />
              <span className="name">{user.username}</span>
              <button
                type="button"
                className="btn solid"
                aria-label={`Accept ${user.username}`}
                onClick={() => act(acceptFriendRequest(user.id), "Couldn't accept.")}
              >
                Accept
              </button>
              <button
                type="button"
                className="btn"
                aria-label={`Decline ${user.username}`}
                onClick={() => act(declineFriendRequest(user.id), "Couldn't decline.")}
              >
                Decline
              </button>
            </div>
          ))}
        </section>
      ) : null}

      {rows.length > 0 ? (
        <section aria-label="Friends">
          <h2>Friends</h2>
          {rows.map(({ friend, playing }) => (
            <div key={friend.id} className="row">
              <Character seed={friend.username} />
              <span className="name">
                {friend.username}
                {playing ? <small>{playing.game.name}</small> : null}
              </span>
              {playing ? (
                <button
                  type="button"
                  className="btn solid"
                  aria-label={`Play with ${friend.username}`}
                  onClick={() => act(openGame(playUrlForEntry(playing)), "Couldn't open it.")}
                >
                  Play
                </button>
              ) : null}
              <button
                type="button"
                className="btn"
                aria-label={`Remove ${friend.username}`}
                onClick={() =>
                  confirm({
                    title: `Remove ${friend.username}?`,
                    action: "Remove",
                    run: () => act(removeFriend(friend.id), "Couldn't remove."),
                  })
                }
              >
                Remove
              </button>
            </div>
          ))}
        </section>
      ) : null}

      {outgoing.length > 0 ? (
        <section aria-label="Sent">
          <h2>Sent</h2>
          {outgoing.map(({ user }) => (
            <div key={user.id} className="row">
              <Character seed={user.username} />
              <span className="name">{user.username}</span>
              <button
                type="button"
                className="btn"
                aria-label={`Cancel request to ${user.username}`}
                onClick={() => act(cancelFriendRequest(user.id), "Couldn't cancel.")}
              >
                Cancel
              </button>
            </div>
          ))}
        </section>
      ) : null}
      {confirmNode}
    </>
  );
}

function AddByName() {
  const [name, setName] = useState("");
  const [local, setLocal] = useState<string | null>(null);
  const action = useAction();
  return (
    <form
      className="flex flex-col gap-2"
      onSubmit={(e) => {
        e.preventDefault();
        const v = validateLookupUsername(name);
        if (!v.ok) return setLocal(name.trim() ? "Not a username" : null);
        void action.run(sendFriendRequest(v.username), "Couldn't send the request.").then((r) => r && setName(""));
      }}
    >
      <div className="flex gap-2">
        <input
          className="field"
          aria-label="Username"
          placeholder="Username"
          value={name}
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          onChange={(e) => {
            setName(e.target.value);
            setLocal(null);
            action.clear();
          }}
        />
        <button type="submit" className="btn solid" disabled={action.pending}>
          Add
        </button>
      </div>
      <ErrorLine>{local ?? action.error}</ErrorLine>
    </form>
  );
}

function InviteLink() {
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const { run, error } = useAction();
  useEffect(() => {
    void run(getMyInvite(), "Couldn't load your link.").then((r) => r && setUrl(r.url));
    return () => window.clearTimeout(timer.current);
  }, [run]);
  return (
    <section aria-label="Invite link" className="flex flex-col gap-1">
      <h2>Invite link</h2>
      <div className="row">
        <span className="name">{url?.replace(/^https?:\/\//, "") ?? ""}</span>
        <button
          type="button"
          className="btn"
          disabled={!url}
          onClick={() =>
            void navigator.clipboard.writeText(url!).then(() => {
              setCopied(true);
              window.clearTimeout(timer.current);
              timer.current = window.setTimeout(() => setCopied(false), 1500);
            })
          }
        >
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <ErrorLine>{error}</ErrorLine>
    </section>
  );
}
