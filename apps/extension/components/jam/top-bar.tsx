import { useEffect, useState, type RefObject } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { canOpenPanel, currentWindowId, openPanel, openShelf } from "../../lib/client";
import { Dots, Heart, ShelfIcon } from "../icons";

export type Surface = "popup" | "sidepanel";

export function TopBar({
  title,
  count,
  liked,
  onLike,
  shelfCount,
  shelfRef,
  surface,
  onFriends,
  onSettings,
}: {
  title: string;
  /** People here, you included. Null until known, or when there is no room. */
  count: number | null;
  liked: boolean;
  /** Absent when this page cannot be liked. */
  onLike?: () => void;
  shelfCount: number;
  shelfRef: RefObject<HTMLButtonElement | null>;
  surface: Surface;
  onFriends: () => void;
  onSettings: () => void;
}) {
  const withPanel = surface === "popup" && canOpenPanel;
  // Read beforehand: opening the panel has to happen right in the click.
  const [windowId, setWindowId] = useState<number | null>(null);
  useEffect(() => {
    if (withPanel) void currentWindowId().then(setWindowId);
  }, [withPanel]);

  return (
    <header className="top">
      <div className="flex-1">
        <h1 title={title}>{title}</h1>
        <small>{count === null ? "" : `${count} here`}</small>
      </div>
      {onLike ? (
        <button type="button" className="ic" aria-label="Like" aria-pressed={liked} onClick={onLike}>
          <Heart filled={liked} />
        </button>
      ) : null}
      <button
        ref={shelfRef}
        type="button"
        className="ic"
        aria-label={`Your shelf, ${shelfCount}`}
        onClick={() => void openShelf()}
      >
        <ShelfIcon />
        {shelfCount > 0 ? (
          <em aria-hidden="true" className="badge not-italic">
            {shelfCount}
          </em>
        ) : null}
      </button>
      <Menu.Root modal={false}>
        <Menu.Trigger className="ic" aria-label="Menu" data-menu>
          <Dots />
        </Menu.Trigger>
        <Menu.Portal>
          <Menu.Content align="end" sideOffset={4} collisionPadding={8} className="menu">
            <Menu.Item className="menu-item" onSelect={onFriends}>
              Friends
            </Menu.Item>
            <Menu.Item className="menu-item" onSelect={onSettings}>
              Settings
            </Menu.Item>
            {withPanel && windowId !== null ? (
              <Menu.Item
                className="menu-item"
                onSelect={() => void openPanel(windowId).then(() => window.close(), () => undefined)}
              >
                Side panel
              </Menu.Item>
            ) : null}
          </Menu.Content>
        </Menu.Portal>
      </Menu.Root>
    </header>
  );
}
