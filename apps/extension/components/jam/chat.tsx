import { memo, useLayoutEffect, useRef } from "react";
import type { RoomMessage } from "@jamful/shared";
import { Character } from "../character";

/** How close to the end still counts as reading the latest. */
const AT_END = 24;

export const Chat = memo(function Chat({
  messages,
  you,
  away,
  onPerson,
}: {
  /** Muted people's messages already left out. */
  messages: RoomMessage[];
  you: string | null;
  away: boolean;
  onPerson: (person: { id: string; username: string }) => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  const atEnd = useRef(true);
  useLayoutEffect(() => {
    const el = box.current!;
    const last = messages[messages.length - 1];
    if (!last || last.user_id === you) atEnd.current = true;
    if (atEnd.current) el.scrollTop = el.scrollHeight;
  }, [messages, you]);
  // A shorter or taller window keeps showing the latest.
  useLayoutEffect(() => {
    const el = box.current!;
    const observer = new ResizeObserver(() => {
      if (atEnd.current) el.scrollTop = el.scrollHeight;
    });
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  return (
    <div
      ref={box}
      role="region"
      aria-label="Chat"
      tabIndex={messages.length ? 0 : -1}
      className={`chat${away ? " away" : ""}`}
      onScroll={(e) => {
        const el = e.currentTarget;
        atEnd.current = el.scrollHeight - el.scrollTop - el.clientHeight < AT_END;
      }}
    >
      {messages.map((m, i) => {
        const first = messages[i - 1]?.user_id !== m.user_id;
        const last = messages[i + 1]?.user_id !== m.user_id;
        const ends = `${first ? " first" : ""}${last ? " last" : ""}`;
        if (m.user_id === you) {
          return (
            <p key={m.id} className={`mine${ends}`}>
              {m.text}
            </p>
          );
        }
        return (
          <div key={m.id} className={`msg${ends}`}>
            {first ? <small>{m.username}</small> : null}
            {last ? (
              <button
                type="button"
                className="face"
                aria-label={m.username}
                onClick={() => onPerson({ id: m.user_id, username: m.username })}
              >
                <Character seed={m.username} />
              </button>
            ) : null}
            <p>{m.text}</p>
          </div>
        );
      })}
    </div>
  );
});
