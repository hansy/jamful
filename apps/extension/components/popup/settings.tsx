import { useMemo } from "react";
import type { Me } from "@jamful/shared";
import { unpackAvatar } from "@jamful/avatar";
import { deleteAccount, disconnectBluesky, setUsageSharing, startOAuth } from "../../lib/client";
import { useOwnAvatar, useSettings } from "../../lib/hooks";
import { BlueskyLogo, Button, Person, Switch, useConfirm } from "../ui";
import type { Go } from "./app";
import { OtherAccountLink, showSignInFailure } from "./sign-up";
import { showFailure, useWork } from "./work";

export function Settings({ me, go }: { me: Me | null; go: Go }) {
  const { usageSharing } = useSettings();
  const [busy, run] = useWork();
  const stats = (
    <div className="flex h-11 items-center">
      <span className="flex-1 text-[15px] font-semibold">Share usage stats</span>
      <Switch
        label="Share usage stats"
        checked={usageSharing === true}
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
      {me.anonymous ? null : <Bluesky handle={me.verified.bluesky} go={go} />}
      <Account anonymous={me.anonymous} />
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
      {me.anonymous ? null : (
        <Button size="sm" data-opens="username" onClick={() => go("username")}>
          Edit name
        </Button>
      )}
    </div>
  );
}

function Bluesky({ handle, go }: { handle: string | null; go: Go }) {
  const [busy, run] = useWork();
  const disconnect = () =>
    void run("change", disconnectBluesky, (e) => showFailure(e, "Couldn't disconnect.", disconnect));
  const connect = () =>
    void run(
      "change",
      () => startOAuth("bluesky"),
      (e) => showSignInFailure(e, connect),
    );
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
      {handle ? null : <OtherAccountLink go={go} />}
    </div>
  );
}

function Account({ anonymous }: { anonymous: boolean }) {
  const [busy, run] = useWork();
  const [confirm, confirmNode] = useConfirm();
  return (
    <div className="flex">
      <Button
        variant="dangerText"
        className="flex-1"
        disabled={busy("leave")}
        onClick={() => confirm({ title: anonymous ? "Delete your data?" : "Delete account?", action: "Delete", run: () => void run("leave", deleteAccount) })}
      >
        Delete {anonymous ? "my data" : "account"}
      </Button>
      {confirmNode}
    </div>
  );
}
