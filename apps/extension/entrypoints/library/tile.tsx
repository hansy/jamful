import { useState } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { formatPlayTime, normalizeFeedbackText, type LikeRecord } from "@jamful/extension-core";
import { FEEDBACK_MAX_LENGTH, type UserPreview } from "@jamful/shared";
import {
  canTrackUrl,
  openGame,
  requestSocialConsent,
  requestTrackingPermission,
  sendFeedback,
  unlike,
  updateLike,
} from "../../lib/client";
import { JamfulClientError } from "../../lib/user-facing-errors";
import { Character } from "../../components/character";
import { GameCover } from "../../components/game-cover";
import { Dots, Pin } from "../../components/icons";
import { Sheet } from "../../components/sheet";
import { ErrorLine } from "../../components/ui";
import { useAction } from "../../components/use-action";

export type Removed = NonNullable<Awaited<ReturnType<typeof unlike>>>;

export function Tile({
  like,
  friend,
  canSendFeedback,
  signedIn,
  onRemoved,
  onError,
}: {
  like: LikeRecord;
  /** A friend playing it now. */
  friend: UserPreview | null;
  canSendFeedback: boolean;
  signedIn: boolean;
  onRemoved: (r: Removed) => void;
  onError: (action: Promise<unknown>) => void;
}) {
  const [writing, setWriting] = useState(false);
  // Only when the site permission was taken away after the game was added.
  const needsPermission = !like.trackingEnabled && canTrackUrl(like.url);
  const time = like.totalPlayMs > 0 ? formatPlayTime(like.totalPlayMs) : null;

  return (
    <li className="book">
      <div className="stand">
        <a
          href={like.url}
          className="cover"
          aria-label={`Play ${like.title}`}
          onClick={(e) => {
            if (e.metaKey || e.ctrlKey || e.shiftKey) return;
            e.preventDefault();
            onError(openGame(like.url));
          }}
        >
          <GameCover coverId={like.coverId} url={like.url} title={like.title} iconUrl={like.iconUrl} />
        </a>
        <button
          type="button"
          className="corner left-2.5"
          aria-label={`Pin ${like.title}`}
          aria-pressed={like.pinned}
          onClick={() => onError(updateLike(like.id, { pinned: !like.pinned }))}
        >
          <span>
            <Pin filled={like.pinned} />
          </span>
        </button>
        <Menu.Root modal={false}>
          <Menu.Trigger className="corner right-2.5" aria-label={`More for ${like.title}`}>
            <span>
              <Dots />
            </span>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content align="end" sideOffset={2} collisionPadding={8} className="menu">
              {signedIn ? (
                <Menu.CheckboxItem
                  className="menu-item"
                  checked={like.sharePresence}
                  onCheckedChange={(v) => onError(updateLike(like.id, { sharePresence: v }))}
                >
                  <span className="flex-1">Share with friends</span>
                  <span aria-hidden="true">{like.sharePresence ? "✓" : ""}</span>
                </Menu.CheckboxItem>
              ) : null}
              {canSendFeedback ? (
                // Opens once the menu has closed, so the two never fight over focus.
                <Menu.Item className="menu-item" onSelect={() => window.setTimeout(() => setWriting(true), 0)}>
                  Send feedback
                </Menu.Item>
              ) : null}
              {needsPermission ? (
                // Gesture-bound: asks before any await.
                <Menu.Item className="menu-item" onSelect={() => onError(requestTrackingPermission(like))}>
                  Allow on this site
                </Menu.Item>
              ) : null}
              <Menu.Item
                className="menu-item"
                onSelect={() =>
                  onError(
                    unlike(like.id).then((r) => {
                      if (r) onRemoved(r);
                    }),
                  )
                }
              >
                Remove
              </Menu.Item>
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </div>
      <div className="px-2.5 pt-2">
        <h2 className="truncate font-semibold" title={like.title}>
          {like.title}
        </h2>
        {time ? <p className="text-[13px] text-mid">{time}</p> : null}
        {friend ? (
          <p className="mt-1 flex items-center gap-2 text-[13px] font-semibold">
            <span className="grid h-7 w-6 place-items-center">
              <span className="scale-[0.6]">
                <Character seed={friend.username} />
              </span>
            </span>
            <span className="truncate">{friend.username}</span>
          </p>
        ) : null}
      </div>
      {writing ? <Feedback like={like} onClose={() => setWriting(false)} /> : null}
    </li>
  );
}

/** A private note to the game's developer. */
function Feedback({ like, onClose }: { like: LikeRecord; onClose: () => void }) {
  const [draft, setDraft] = useState("");
  const [sent, setSent] = useState(false);
  const action = useAction();
  return (
    <Sheet label={`Feedback for ${like.title}`} onClose={onClose}>
      <form
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          // Gesture-bound (Firefox consent): ask before any await.
          const consent = requestSocialConsent();
          const text = normalizeFeedbackText(draft);
          if (!text) return;
          const done = consent.then((ok) => {
            if (!ok) throw new JamfulClientError("consent_required", "");
            return sendFeedback(like.url, text);
          });
          void action
            .run(
              done.then(() => true),
              "Couldn't send.",
            )
            .then((r) => r && setSent(true));
        }}
      >
        <h2 className="truncate text-lg font-bold">{like.title}</h2>
        <textarea
          autoFocus
          aria-label="Feedback"
          placeholder="To the developer"
          value={draft}
          maxLength={FEEDBACK_MAX_LENGTH}
          readOnly={sent}
          onChange={(e) => setDraft(e.target.value)}
          className="h-32 resize-none rounded-2xl border-2 border-ink px-4 py-3 text-base"
        />
        <ErrorLine>{action.error}</ErrorLine>
        <div className="flex gap-2">
          <button type="button" className="btn flex-1" onClick={onClose}>
            {sent ? "Close" : "Cancel"}
          </button>
          <button type="submit" className="btn solid flex-1" disabled={sent || action.pending || !draft.trim()}>
            {sent ? "Sent" : "Send"}
          </button>
        </div>
      </form>
    </Sheet>
  );
}
