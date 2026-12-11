import { useEffect, useState } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import * as Popover from "@radix-ui/react-popover";
import { formatPlayTime, normalizeFeedbackText, type LikeRecord } from "@jamful/extension-core";
import { FEEDBACK_MAX_LENGTH, type UserPreview } from "@jamful/shared";
import {
  canTrackUrl,
  ensureAccount,
  openGame,
  requestSocialConsent,
  requestTrackingPermission,
  sendFeedback,
  unlike,
  updateLike,
} from "../../lib/client";
import { JamfulClientError, userFriendlyError } from "../../lib/user-facing-errors";
import { Avatar } from "../../components/avatar";
import { useConfirm } from "../../components/confirm";
import { Cover } from "../../components/cover";
import { Hint } from "../../components/hint";
import { Check, Clock, Dots, Message, Pin, Shield, Trash } from "../../components/icons";
import { Button, ErrorLine } from "../../components/ui";
import { cn } from "../../lib/utils";

export type Removed = NonNullable<Awaited<ReturnType<typeof unlike>>>;

export const MENU = "pop z-50 rounded-menu border border-line bg-raised p-1.5 shadow-pop";
/** A menu takes about 90 ms to animate out; what it opens waits for that. */
export const AFTER_MENU_MS = 120;
export const MENU_ITEM =
  "flex h-10 w-full items-center gap-3 rounded-item px-3 text-left text-[15px] text-ink outline-none select-none data-[highlighted]:bg-field";

function minutesPlayed(ms: number): string {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  return `${minutes.toLocaleString()} ${minutes === 1 ? "minute" : "minutes"} played`;
}

const CORNER =
  "absolute top-1 z-10 flex size-11 items-center justify-center rounded-full opacity-0 transition-opacity group-hover/tile:opacity-100 focus-visible:opacity-100";
const CORNER_DOT = "flex size-8 items-center justify-center rounded-full bg-ground text-ink";

export function Tile({
  like,
  large,
  index,
  friend,
  hasAccount,
  verified,
  onNeedVerify,
  composeNow,
  onComposeOpened,
  onRemoved,
}: {
  like: LikeRecord;
  large: boolean;
  /** Position in the wall, for the staggered arrival. */
  index: number;
  friend: UserPreview | null;
  hasAccount: boolean;
  /** The account has a verified email or X (needed to send feedback). */
  verified: boolean;
  onNeedVerify: () => void;
  /** True right after verifying for this game: open its feedback note. */
  composeNow: boolean;
  onComposeOpened: () => void;
  onRemoved: (r: Removed) => void;
}) {
  const time = like.totalPlayMs > 0 ? formatPlayTime(like.totalPlayMs) : null;
  return (
    <div className="tile-in group/tile relative" style={{ "--i": index } as React.CSSProperties}>
      <a
        href={like.url}
        aria-label={`Play ${like.title}`}
        onClick={(e) => {
          if (e.metaKey || e.ctrlKey || e.shiftKey) return;
          e.preventDefault();
          void openGame(like.url);
        }}
        className="block"
      >
        <Cover
          coverId={like.coverId}
          iconUrl={like.iconUrl}
          title={like.title}
          seed={like.url}
          iconSize={large ? 72 : 48}
          className={cn(
            "transition-[filter,transform] duration-200 group-hover/tile:scale-[1.012] group-hover/tile:brightness-110",
            large ? "aspect-video rounded-card" : "aspect-[16/10] rounded-tile",
          )}
        >
          <div className={cn("absolute flex flex-col items-start", large ? "inset-x-3 bottom-3 gap-2" : "inset-x-2 bottom-2 gap-1.5")}>
            {friend ? (
              <div
                className={cn(
                  "flex max-w-full items-center rounded-full bg-ground font-semibold",
                  large ? "h-[30px] gap-2 pr-3 pl-1 text-[13px]" : "h-[26px] gap-1.5 pr-2.5 pl-[3px] text-xs",
                )}
              >
                <Avatar name={friend.username} size={large ? 22 : 20} status="live" />
                <span className="truncate">{friend.username}</span>
              </div>
            ) : null}
            <div className="flex w-full items-end justify-between gap-2">
              <div
                title={like.title}
                className={cn(
                  "min-w-0 truncate rounded-[8px] bg-ground font-semibold text-ink",
                  large ? "px-3 py-1.5 font-display text-[17px] font-bold" : "px-2.5 py-1 text-sm",
                )}
              >
                {like.title}
              </div>
              {time ? (
                <Hint side="top" delay={250} text={minutesPlayed(like.totalPlayMs)}>
                  <div
                    aria-label={minutesPlayed(like.totalPlayMs)}
                    className={cn(
                      "flex shrink-0 items-center gap-1 rounded-[8px] bg-ground text-muted",
                      large ? "px-2.5 py-1.5 text-[13px]" : "px-2 py-1 text-xs",
                    )}
                  >
                    <Clock size={large ? 14 : 12} />
                    {time}
                  </div>
                </Hint>
              ) : null}
            </div>
          </div>
        </Cover>
      </a>
      <button
        type="button"
        aria-label={like.pinned ? `Unpin ${like.title}` : `Pin ${like.title} to the top`}
        aria-pressed={like.pinned}
        onClick={() => void updateLike(like.id, { pinned: !like.pinned }).catch(() => undefined)}
        className={cn(CORNER, "left-1")}
      >
        <span className={cn(CORNER_DOT, like.pinned && "text-amber")}>
          <Pin size={17} filled={like.pinned} />
        </span>
      </button>
      <TileMenu
        like={like}
        hasAccount={hasAccount}
        verified={verified}
        onNeedVerify={onNeedVerify}
        composeNow={composeNow}
        onComposeOpened={onComposeOpened}
        onRemoved={onRemoved}
      />
    </div>
  );
}

/** The "..." button on a cover: a menu, and the feedback note it can open in its place. */
function TileMenu({
  like,
  hasAccount,
  verified,
  onNeedVerify,
  composeNow,
  onComposeOpened,
  onRemoved,
}: {
  like: LikeRecord;
  hasAccount: boolean;
  verified: boolean;
  onNeedVerify: () => void;
  composeNow: boolean;
  onComposeOpened: () => void;
  onRemoved: (r: Removed) => void;
}) {
  const [menu, setMenu] = useState(false);
  const [panel, setPanel] = useState<"compose" | "sent" | null>(null);
  const [draft, setDraft] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirm, confirmNode] = useConfirm();

  // Just verified for this game: open the note it was after.
  useEffect(() => {
    if (!composeNow) return;
    setPanel("compose");
    onComposeOpened();
  }, [composeNow, onComposeOpened]);

  useEffect(() => {
    if (panel !== "sent") return;
    const t = window.setTimeout(() => setPanel(null), 1600);
    return () => window.clearTimeout(t);
  }, [panel]);

  // Only when the site permission was taken away after the game was added: play time and presence are off until it is back.
  const needsPermission = !like.trackingEnabled && canTrackUrl(like.url);

  const send = () => {
    // Gesture-bound (Firefox consent): ask before any await.
    const consent = requestSocialConsent();
    const text = normalizeFeedbackText(draft);
    if (!text) {
      setError("Write a message first.");
      return;
    }
    setSending(true);
    setError(null);
    consent
      .then((ok) => {
        if (!ok) throw new JamfulClientError("consent_required", "");
        return hasAccount ? undefined : ensureAccount();
      })
      .then(() => sendFeedback(like.url, text))
      .then(
        () => {
          setSending(false);
          setDraft("");
          setPanel("sent");
        },
        (e: unknown) => {
          setSending(false);
          setError(userFriendlyError(e, "Couldn't send. Try again."));
        },
      );
  };

  return (
    <Popover.Root
      open={panel !== null}
      onOpenChange={(open) => {
        if (!open) {
          setPanel(null);
          setError(null);
        }
      }}
    >
      <Menu.Root open={menu} onOpenChange={setMenu} modal={false}>
        <Popover.Anchor asChild>
          <Menu.Trigger
            aria-label={`More for ${like.title}`}
            className={cn(CORNER, "right-1 data-[state=open]:opacity-100", panel && "opacity-100")}
          >
            <span className={CORNER_DOT}>
              <Dots />
            </span>
          </Menu.Trigger>
        </Popover.Anchor>

        <Menu.Portal>
          <Menu.Content
            align="end"
            sideOffset={-2}
            collisionPadding={8}
            onCloseAutoFocus={(e) => e.preventDefault()}
            className={cn(MENU, "w-[292px] whitespace-nowrap")}
          >
            {/* Opens once the menu has finished closing, so the two never fight over focus. */}
            <Menu.Item
              className={MENU_ITEM}
              onSelect={() => window.setTimeout(() => (verified ? setPanel("compose") : onNeedVerify()), AFTER_MENU_MS)}
            >
              <Message size={18} className="shrink-0 text-muted" />
              Send feedback to the developer
            </Menu.Item>
            {needsPermission ? (
              <Menu.Item
                className={MENU_ITEM}
                onSelect={() => {
                  // Gesture-bound: request the permission before any await.
                  void requestTrackingPermission(like).catch(() => undefined);
                }}
              >
                <Shield size={18} className="shrink-0 text-muted" />
                <span className="truncate">Allow Jamful on this site again</span>
              </Menu.Item>
            ) : null}
            <Menu.Item
              className={MENU_ITEM}
              onSelect={() =>
                // Asked once the menu has closed, so the two never fight over focus.
                window.setTimeout(
                  () =>
                    confirm({
                      title: `Remove ${like.title}?`,
                      body: "It leaves your games and its play time goes with it.",
                      action: "Remove",
                      run: () => {
                        void unlike(like.id).then(
                          (r) => {
                            if (r) onRemoved(r);
                          },
                          () => undefined,
                        );
                      },
                    }),
                  AFTER_MENU_MS,
                )
              }
            >
              <Trash size={18} className="shrink-0 text-muted" />
              Remove from your games
            </Menu.Item>
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>

      <Popover.Portal>
        {panel === "sent" ? (
          <Popover.Content
            align="end"
            sideOffset={-2}
            collisionPadding={8}
            onOpenAutoFocus={(e) => e.preventDefault()}
            className={cn(MENU, "flex h-10 items-center gap-2 rounded-full py-0 pr-3.5 pl-2.5 text-sm font-semibold")}
          >
            <Check className="text-amber" />
            Sent
          </Popover.Content>
        ) : (
          <Popover.Content
            align="end"
            sideOffset={-2}
            collisionPadding={8}
            className={cn(MENU, "flex w-[280px] max-w-[calc(100vw-16px)] flex-col gap-2.5 p-3")}
          >
            <textarea
              autoFocus
              aria-label={`Feedback for the developer of ${like.title}`}
              placeholder="To the developer"
              value={draft}
              maxLength={FEEDBACK_MAX_LENGTH}
              onChange={(e) => {
                setDraft(e.target.value);
                setError(null);
              }}
              className="h-28 resize-none rounded-item border border-line bg-ground px-3 py-2.5 text-sm leading-[1.4] text-ink outline-none placeholder:text-away focus:border-amber"
            />
            <ErrorLine className="px-0.5">{error}</ErrorLine>
            <div className="flex justify-end gap-2">
              <Popover.Close asChild>
                <Button variant="ghost" className="h-10 px-3.5 text-sm" onClick={() => setDraft("")}>
                  Cancel
                </Button>
              </Popover.Close>
              <Button variant="amber" className="h-10 px-[18px] text-sm" disabled={sending} onClick={send}>
                Send
              </Button>
            </div>
          </Popover.Content>
        )}
      </Popover.Portal>
      {confirmNode}
    </Popover.Root>
  );
}
