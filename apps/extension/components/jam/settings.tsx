import { PRODUCT_METADATA, type FriendRequestPolicy } from "@jamful/shared";
import {
  deleteAccount,
  openUrl,
  openAvatar,
  setFriendRequestPolicy,
  setInvisible,
  setUsageSharing,
  signOut,
  unmute,
} from "../../lib/client";
import { useAccount, useMuted, useSettings } from "../../lib/hooks";
import { Character } from "../character";
import { useConfirm } from "../sheet";
import { ErrorLine, Switch } from "../ui";
import { useAction } from "../use-action";

const POLICIES: { value: FriendRequestPolicy; label: string }[] = [
  { value: "anyone", label: "Anyone" },
  { value: "invite_only", label: "Invite link only" },
];

export function Settings({ onSignUp, onUsername }: { onSignUp: () => void; onUsername: () => void }) {
  const account = useAccount();
  const signedIn = account.status === "active";
  const me = account.status === "active" ? account.me : null;
  const settings = useSettings();
  const muted = useMuted();
  const action = useAction();
  const act = (p: Promise<unknown>) => void action.run(p, "Couldn't save.");
  const [confirm, confirmNode] = useConfirm();

  return (
    <>
      <button className="btn" type="button" onClick={openAvatar}>Edit avatar</button>
      {signedIn ? (
        me ? (
          <div className="row">
            <Character me />
            <span className="name">{me.username}</span>
            <button type="button" className="btn" aria-label="Edit username" onClick={onUsername}>
              Edit
            </button>
          </div>
        ) : null
      ) : (
        <button type="button" className="btn solid" onClick={onSignUp}>
          Sign up
        </button>
      )}

      <div>
        <div className="row">
          <span className="name">Hidden</span>
          <Switch label="Hidden" checked={settings.invisible} onChange={(v) => act(setInvisible(v))} />
        </div>
        <div className="row">
          <span className="name">Share play stats</span>
          <Switch label="Share play stats" checked={settings.usageSharing} onChange={(v) => act(setUsageSharing(v))} />
        </div>
      </div>

      {me ? (
        <fieldset>
          <legend className="text-[13px] font-bold text-mid">Who can add me</legend>
          {POLICIES.map((p) => (
            <label key={p.value} className="row cursor-pointer">
              <span className="name">{p.label}</span>
              <input
                type="radio"
                name="policy"
                className="size-5 accent-ink"
                checked={me.settings.friend_requests === p.value}
                onChange={() => act(setFriendRequestPolicy(p.value))}
              />
            </label>
          ))}
        </fieldset>
      ) : null}

      {muted.length > 0 ? (
        <section aria-label="Muted">
          <h2>Muted</h2>
          {muted.map((m) => (
            <div key={m.id} className="row">
              <Character seed={m.username} />
              <span className="name">{m.username}</span>
              <button type="button" className="btn" aria-label={`Unmute ${m.username}`} onClick={() => act(unmute(m.id))}>
                Unmute
              </button>
            </div>
          ))}
        </section>
      ) : null}

      <ErrorLine>{action.error}</ErrorLine>

      {signedIn ? (
        <div className="flex gap-2">
          <button type="button" className="btn flex-1" onClick={() => act(signOut())}>
            Sign out
          </button>
          <button
            type="button"
            className="btn flex-1"
            onClick={() =>
              confirm({ title: "Delete account?", action: "Delete", run: () => act(deleteAccount()) })
            }
          >
            Delete account
          </button>
        </div>
      ) : null}
      <button
        type="button"
        className="min-h-11 self-center text-[13px] text-mid underline"
        onClick={() => void openUrl(`${PRODUCT_METADATA.siteUrl}/privacy`)}
      >
        Privacy
      </button>
      {confirmNode}
    </>
  );
}
