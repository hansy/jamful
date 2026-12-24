import { useEffect, useRef, useState } from "react";
import type { RoomMessage } from "@jamful/shared";

const TALK_MS = 2400;

export type Talk = {
  /** What each person is saying right now, by their id. */
  saying: ReadonlyMap<string, string>;
  /** The latest to speak, while still speaking: the others look their way. */
  speaker: string | null;
  /** The latest new message, for screen readers. */
  said: string;
};

const QUIET: Talk = { saying: new Map(), speaker: null, said: "" };

/** Turns new messages (not the history a room starts with) into people talking. */
export function useTalk(url: string | null, ready: boolean, messages: RoomMessage[], muted: ReadonlySet<string>): Talk {
  const [talk, setTalk] = useState<Talk>(QUIET);
  const seen = useRef<{ url: string | null; ids: Set<string> } | null>(null);
  const timers = useRef(new Map<string, number>());

  const stop = () => {
    for (const t of timers.current.values()) window.clearTimeout(t);
    timers.current.clear();
  };

  useEffect(() => {
    if (seen.current && seen.current.url !== url) {
      seen.current = null;
      stop();
      setTalk(QUIET);
    }
    if (!ready) return;
    if (!seen.current) {
      seen.current = { url, ids: new Set(messages.map((m) => m.id)) };
      return;
    }
    const fresh = messages.filter((m) => !seen.current!.ids.has(m.id) && !muted.has(m.user_id));
    seen.current.ids = new Set(messages.map((m) => m.id));
    // Many at once is the history caught up after a reconnect, not people talking now.
    if (fresh.length > 2) return;
    for (const m of fresh) {
      setTalk((t) => ({
        saying: new Map(t.saying).set(m.user_id, m.text),
        speaker: m.user_id,
        said: `${m.username}: ${m.text}`,
      }));
      window.clearTimeout(timers.current.get(m.user_id));
      timers.current.set(
        m.user_id,
        window.setTimeout(() => {
          setTalk((t) => {
            const saying = new Map(t.saying);
            saying.delete(m.user_id);
            return { ...t, saying, speaker: t.speaker === m.user_id ? null : t.speaker };
          });
        }, TALK_MS),
      );
    }
  }, [url, ready, messages, muted]);

  useEffect(() => stop, []);
  return talk;
}
