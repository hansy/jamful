import { useMemo, useState } from "react";
import type { Me } from "@jamful/shared";
import { unpackAvatar } from "@jamful/avatar";
import { deleteAccount, disconnectBluesky, setUsageSharing, startOAuth } from "../../lib/client";
import { useOwnAvatar, useSettings } from "../../lib/hooks";
import { userFriendlyError } from "../../lib/user-facing-errors";
import { BlueskyLogo, Button, ErrorLine, Person, Switch, useConfirm } from "../ui";
import type { Go } from "./app";
import { oauthError, OtherAccountLink } from "./sign-up";
import { useWork } from "./work";

/** `error`: adding Bluesky in a tab did not work out. */
export function Settings({ me, error, go }: { me: Me | null; error: string | null; go: Go }) {
  const { usageSharing } = useSettings();
  const [busy, run] = useWork();
  const stats = (
    <div className="flex h-11 items-center">
      <span className="flex-1 text-[15px] font-semibold">Share play stats</span>
      <Switch
        label="Share play stats"
        checked={usageSharing}
        disabled={busy("stats")}
        onChange={(on) => void run("stats", () => setUsageSharing(on))}
      />
    </div>
  );
  if (!me) return stats;
  return (
    <>
      <You me={me} go={go} />
      {stats}
      <Bluesky handle={me.verified.bluesky} failed={error} go={go} />
      <Account />
    </>
  );
}

function You({ me, go }: { me: Me; go: Go }) {
  const packed = useOwnAvatar();
  const avatar = useMemo(() => unpackAvatar(packed), [packed]);
  return (
    <div className="flex h-12 items-center gap-3">
      {avatar ? <Person avatar={avatar} size={48} /> : null}
      <div className="min-w-0 flex-1 truncate text-[17px] font-semibold">{me.username}</div>
      <Button size="sm" data-opens="username" onClick={() => go("username")}>
        Edit name
      </Button>
    </div>
  );
}

function Bluesky({ handle, failed, go }: { handle: string | null; failed: string | null; go: Go }) {
  const [busy, run] = useWork();
  const [error, setError] = useState(failed);
  const disconnect = () => {
    setError(null);
    void run("change", disconnectBluesky, (e) => setError(userFriendlyError(e, "Couldn't disconnect. Try again.")));
  };
  const connect = () => {
    setError(null);
    void run(
      "change",
      () => startOAuth("bluesky"),
      (e) => setError(oauthError(e)),
    );
  };
  return (
    <div>
      <div className="flex min-h-11 items-center gap-3">
        <BlueskyLogo />
        <div className="min-w-0 flex-1">
          <div className="text-[15px] leading-[22px] font-semibold">Bluesky</div>
          {handle ? <div className="truncate text-[13px] leading-[19px] text-muted">{handle}</div> : null}
        </div>
        <Button size="sm" disabled={busy("change")} onClick={handle ? disconnect : connect}>
          {handle ? "Disconnect" : "Connect"}
        </Button>
      </div>
      <ErrorLine className="mt-1 px-0.5!">{error}</ErrorLine>
      {handle ? null : <OtherAccountLink go={go} />}
    </div>
  );
}

function Account() {
  const [busy, run] = useWork();
  const [confirm, confirmNode] = useConfirm();
  return (
    <div className="flex">
      <Button
        variant="dangerText"
        className="flex-1"
        disabled={busy("leave")}
        onClick={() => confirm({ title: "Delete account?", action: "Delete", run: () => void run("leave", deleteAccount) })}
      >
        Delete account
      </Button>
      {confirmNode}
    </div>
  );
}
