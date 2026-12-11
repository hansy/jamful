import { useEffect, useRef, useState } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { validateLookupUsername } from "@jamful/extension-core";
import {
  acceptFriendRequest,
  blockUser,
  cancelFriendRequest,
  declineFriendRequest,
  getMyInvite,
  removeFriend,
  sendFriendRequest,
} from "../../lib/client";
import { useFriends } from "../../lib/hooks";
import { useFriendsWithPresence } from "../../lib/hooks";
import { userFriendlyError } from "../../lib/user-facing-errors";
import { useConfirm } from "../../components/confirm";
import { Avatar } from "../../components/avatar";
import { Close, Dots } from "../../components/icons";
import { Button, ErrorLine, FIELD, IconButton, SectionLabel } from "../../components/ui";
import { useAction } from "../../components/use-action";

export function FriendsView() {
  const friends = useFriends();
  const { rows } = useFriendsWithPresence();
  const incoming = friends.data?.incoming ?? [];
  const outgoing = friends.data?.outgoing ?? [];
  const [rowError, setRowError] = useState<{ id: string; message: string } | null>(null);
  const [confirm, confirmNode] = useConfirm();

  const act = (id: string, p: Promise<unknown>, fallback: string) => {
    setRowError(null);
    void p.catch((e: unknown) => setRowError({ id, message: userFriendlyError(e, fallback) }));
  };

  return (
    <div className="flex min-h-0 grow flex-col gap-[22px] overflow-y-auto px-4 pt-1 pb-4 [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin]">
      <AddByName />

      {incoming.length > 0 ? (
        <section className="flex flex-col gap-2">
          <SectionLabel>Requests</SectionLabel>
          {incoming.map(({ user }) => (
            <div key={user.id}>
              <div className="flex items-center gap-3">
                <Avatar name={user.username} />
                <div className="min-w-0 grow truncate text-[15px] font-semibold">{user.username}</div>
                <Button
                  variant="amber"
                  onClick={() => act(user.id, acceptFriendRequest(user.id), "Couldn't accept.")}
                >
                  Accept
                </Button>
                <IconButton
                  aria-label="Decline"
                  className="bg-field"
                  onClick={() => act(user.id, declineFriendRequest(user.id), "Couldn't decline.")}
                >
                  <Close />
                </IconButton>
              </div>
              {rowError?.id === user.id ? <ErrorLine className="pt-1">{rowError.message}</ErrorLine> : null}
            </div>
          ))}
        </section>
      ) : null}

      {outgoing.length > 0 ? (
        <section className="flex flex-col gap-2">
          <SectionLabel>Sent</SectionLabel>
          {outgoing.map(({ user }) => (
            <div key={user.id}>
              <div className="flex items-center gap-3">
                <Avatar name={user.username} muted />
                <div className="min-w-0 grow truncate text-[15px] font-medium text-muted">{user.username}</div>
                <IconButton
                  aria-label="Cancel request"
                  className="bg-field"
                  onClick={() => act(user.id, cancelFriendRequest(user.id), "Couldn't cancel.")}
                >
                  <Close />
                </IconButton>
              </div>
              {rowError?.id === user.id ? <ErrorLine className="pt-1">{rowError.message}</ErrorLine> : null}
            </div>
          ))}
        </section>
      ) : null}

      <InviteLink />

      {rows.length > 0 ? (
        <section className="flex flex-col gap-1">
          <SectionLabel className="pb-1">Friends</SectionLabel>
          {rows.map(({ friend }) => (
            <div key={friend.id}>
              <div className="flex items-center gap-3">
                <Avatar name={friend.username} />
                <div className="min-w-0 grow truncate text-[15px] font-semibold">{friend.username}</div>
                <Menu.Root>
                  <Menu.Trigger asChild>
                    <IconButton aria-label={`More for ${friend.username}`} className="text-muted">
                      <Dots />
                    </IconButton>
                  </Menu.Trigger>
                  <Menu.Portal>
                    <Menu.Content
                      align="end"
                      sideOffset={2}
                      collisionPadding={10}
                      className="pop z-50 w-[170px] rounded-[14px] border border-line bg-raised p-1.5 shadow-pop"
                    >
                      {(
                        [
                          [
                            "Remove",
                            () =>
                              confirm({
                                title: `Remove ${friend.username}?`,
                                body: "You stop seeing what each other is playing.",
                                action: "Remove",
                                run: () => act(friend.id, removeFriend(friend.id), "Couldn't remove."),
                              }),
                          ],
                          [
                            "Block",
                            () =>
                              confirm({
                                title: `Block ${friend.username}?`,
                                body: "They're removed from your friends and can't add you again.",
                                action: "Block",
                                run: () => act(friend.id, blockUser(friend.id), "Couldn't block."),
                              }),
                          ],
                        ] as const
                      ).map(([label, run]) => (
                        <Menu.Item
                          key={label}
                          onSelect={() => window.setTimeout(run, 120)}
                          className="flex h-11 items-center rounded-item px-3 text-[15px] outline-none data-[highlighted]:bg-field"
                        >
                          {label}
                        </Menu.Item>
                      ))}
                    </Menu.Content>
                  </Menu.Portal>
                </Menu.Root>
              </div>
              {rowError?.id === friend.id ? <ErrorLine className="pt-1">{rowError.message}</ErrorLine> : null}
            </div>
          ))}
        </section>
      ) : null}
      {confirmNode}
    </div>
  );
}

function AddByName() {
  const [name, setName] = useState("");
  const action = useAction();
  const [local, setLocal] = useState<string | null>(null);

  const submit = () => {
    const v = validateLookupUsername(name);
    if (!v.ok) {
      setLocal(name.trim() ? "Not a valid username." : null);
      return;
    }
    setLocal(null);
    void action.run(sendFriendRequest(v.username), "Couldn't send the request.").then((r) => {
      if (r) setName("");
    });
  };

  return (
    <div className="flex flex-col gap-2">
      <form
        className="flex gap-2"
        onSubmit={(e) => {
          e.preventDefault();
          submit();
        }}
      >
        <input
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
          className={FIELD}
        />
        <Button type="submit" variant="amber" disabled={action.pending} className="h-[46px] px-5 text-[15px]">
          Add
        </Button>
      </form>
      <ErrorLine>{local ?? action.error}</ErrorLine>
    </div>
  );
}

function InviteLink() {
  const [url, setUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);
  const action = useAction();

  useEffect(() => {
    void action.run(getMyInvite(), "Couldn't load your link.").then((r) => {
      if (r) setUrl(r.url);
    });
    return () => window.clearTimeout(timer.current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <section className="flex flex-col gap-2">
      <SectionLabel>Invite link</SectionLabel>
      <div className="flex h-[52px] items-center gap-2 rounded-full bg-surface pr-1.5 pl-4">
        <div className="min-w-0 grow truncate text-sm text-ink-soft">{url ? url.replace(/^https?:\/\//, "") : ""}</div>
        <Button
          disabled={!url}
          className="h-10 px-4"
          onClick={() => {
            if (!url) return;
            void navigator.clipboard.writeText(url).then(() => {
              setCopied(true);
              window.clearTimeout(timer.current);
              timer.current = window.setTimeout(() => setCopied(false), 1500);
            });
          }}
        >
          {copied ? "Copied" : "Copy"}
        </Button>
      </div>
      <ErrorLine>{action.error}</ErrorLine>
    </section>
  );
}
