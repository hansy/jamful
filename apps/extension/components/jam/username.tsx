import { useEffect, useState } from "react";
import { validateCustomUsername } from "@jamful/extension-core";
import { checkUsername, claimUsername } from "../../lib/client";
import { useAccount } from "../../lib/hooks";
import { Character } from "../character";
import { ErrorLine } from "../ui";
import { useAction } from "../use-action";

const CHECK_AFTER_MS = 350;

export function Username({ skippable, onDone }: { skippable?: boolean; onDone: () => void }) {
  const me = useAccount().me;
  const [typed, setTyped] = useState<string | null>(null);
  const [status, setStatus] = useState<{ name: string; label: string; ok: boolean } | null>(null);
  const save = useAction();
  const value = typed ?? me?.username ?? "";
  const valid = validateCustomUsername(value);
  const changed = valid.ok ? valid.username !== me?.username : value !== me?.username;
  const name = valid.ok && changed ? valid.username : null;

  useEffect(() => {
    if (!name) return;
    let live = true;
    const t = window.setTimeout(() => {
      checkUsername(name).then(
        (r) => {
          if (!live) return;
          const label = r.available ? "Available" : r.reason === "taken" || r.reason === "held" ? "Taken" : "Not allowed";
          setStatus({ name, label, ok: r.available });
        },
        () => undefined,
      );
    }, CHECK_AFTER_MS);
    return () => {
      live = false;
      window.clearTimeout(t);
    };
  }, [name]);

  const checked = status && status.name === name ? status : null;
  const format = !valid.ok && changed && value !== "" ? "3 to 20: a-z, 0-9, _" : null;

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name || checked?.ok === false) return;
        void save.run(claimUsername(name), "Couldn't save.").then((r) => r && onDone());
      }}
    >
      <span className="mx-auto mt-6 mb-10 scale-[2]">
        <Character me />
      </span>
      <input
        autoFocus
        className="field"
        aria-label="Username"
        value={value}
        autoComplete="off"
        autoCapitalize="off"
        spellCheck={false}
        maxLength={24}
        onFocus={(e) => e.target.select()}
        onChange={(e) => {
          setTyped(e.target.value);
          save.clear();
        }}
      />
      <p role="status" className="h-5 text-center text-[13px] text-mid">
        {format ?? checked?.label ?? ""}
      </p>
      <ErrorLine>{save.error}</ErrorLine>
      <button type="submit" className="btn solid" disabled={!name || checked?.ok === false || save.pending}>
        Save
      </button>
      {skippable ? (
        <button type="button" className="btn" onClick={onDone}>
          Skip
        </button>
      ) : null}
    </form>
  );
}
