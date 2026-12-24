import { useState } from "react";
import { mute, report, sendFriendRequest, unmute } from "../../lib/client";
import { useAccount, useFriends, useMuted } from "../../lib/hooks";
import { Character } from "../character";
import { Sheet } from "../sheet";
import { ErrorLine } from "../ui";
import { useAction } from "../use-action";

export type Person = { id: string; username: string };

export function PersonSheet({
  person,
  url,
  lastText,
  onSignUp,
  onClose,
}: {
  person: Person;
  url: string;
  /** Their latest message, sent along with a report. */
  lastText: string | undefined;
  onSignUp: () => void;
  onClose: () => void;
}) {
  const signedIn = useAccount().status === "active";
  const friends = useFriends().data;
  const isMuted = useMuted().some((m) => m.id === person.id);
  const [sure, setSure] = useState(false);
  const action = useAction();
  const isFriend = friends?.friends.some((f) => f.id === person.id);
  const asked = friends?.outgoing.some((r) => r.user.id === person.id);
  const [sent, setSent] = useState(false);

  return (
    <Sheet label={person.username} onClose={onClose}>
      <div className="mb-3 flex items-center gap-3 text-lg font-bold">
        <span className="scale-[1.15]">
          <Character seed={person.username} />
        </span>
        <span className="truncate">{person.username}</span>
      </div>
      <div className="grid gap-2">
        {isFriend ? null : (
          <button
            type="button"
            className="btn"
            disabled={sent || asked || action.pending}
            onClick={() => {
              if (!signedIn) return onSignUp();
              void action
                .run(sendFriendRequest(person.username), "Couldn't send the request.")
                .then((r) => r && setSent(true));
            }}
          >
            {sent || asked ? "Sent" : "Add friend"}
          </button>
        )}
        <button
          type="button"
          className="btn"
          onClick={() => {
            const done = isMuted ? unmute(person.id) : mute(person);
            void action.run(done, "Couldn't save.").then((r) => r !== undefined && onClose());
          }}
        >
          {isMuted ? "Unmute" : "Mute"}
        </button>
        {signedIn ? (
          <button
            type="button"
            className={`btn${sure ? " solid" : ""}`}
            disabled={action.pending}
            onClick={() => {
              if (!sure) return setSure(true);
              void action
                .run(report(person.id, url, lastText), "Couldn't report.")
                .then((r) => r !== undefined && onClose());
            }}
          >
            {sure ? "Confirm report" : "Report"}
          </button>
        ) : null}
        <ErrorLine>{action.error}</ErrorLine>
      </div>
    </Sheet>
  );
}
