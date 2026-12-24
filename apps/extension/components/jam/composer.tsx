import { useEffect, useRef, useState } from "react";
import { CHAT_MAX_LENGTH, type RoomErrorCode } from "@jamful/shared";
import { SendArrow } from "../icons";

const REFUSALS: Record<RoomErrorCode, string> = {
  too_fast: "Slow down",
  no_links: "No links",
  verification_required: "Verify email",
  invalid_request: "Not sent",
};
const NOTE_MS = 2500;

export function Composer({
  say,
  refused,
}: {
  say: (text: string) => boolean;
  refused: { error: RoomErrorCode } | null;
}) {
  const [text, setText] = useState("");
  const [note, setNote] = useState<string | null>(null);
  const sent = useRef("");

  useEffect(() => {
    if (!refused) return;
    // Put back what was refused, unless something new is being written.
    setText((now) => now || sent.current);
    setNote(REFUSALS[refused.error] ?? "Not sent");
  }, [refused]);
  useEffect(() => {
    if (!note) return;
    const t = window.setTimeout(() => setNote(null), NOTE_MS);
    return () => window.clearTimeout(t);
  }, [note, refused]);

  return (
    <form
      className="say"
      onSubmit={(e) => {
        e.preventDefault();
        const message = text.trim();
        if (!message) return;
        if (!say(message)) return setNote("Not sent");
        sent.current = message;
        setText("");
        setNote(null);
      }}
    >
      <p role="status">{note ? <span className="note">{note}</span> : null}</p>
      <input
        className="field"
        aria-label="Message"
        placeholder="Message"
        value={text}
        maxLength={CHAT_MAX_LENGTH}
        autoComplete="off"
        enterKeyHint="send"
        onChange={(e) => setText(e.target.value)}
        // Enter that picks an input method's suggestion must not send. Safari reports it only as key 229.
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault();
        }}
      />
      <button type="submit" className="send" aria-label="Send">
        <span>
          <SendArrow />
        </span>
      </button>
    </form>
  );
}
