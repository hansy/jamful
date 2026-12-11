/**
 * Toolbar popup: header, then one of home / add friends / settings.
 * Data comes only from lib/client.ts (actions) and lib/hooks.ts (live state).
 */
import { useEffect, useRef, useState } from "react";
import * as Menu from "@radix-ui/react-dropdown-menu";
import { openLibrary, refreshMe, setInvisible } from "../../lib/client";
import { useAccount, useEmailFlow, useFeed, useSettings, useStoreLoaded } from "../../lib/hooks";
import { emailFlowStore } from "../../lib/stores";
import { Avatar } from "../../components/avatar";
import { Hint } from "../../components/hint";
import { Back, Check, Grid, Logo } from "../../components/icons";
import { cn } from "../../lib/utils";
import { HomeView } from "./home-view";
import { FriendsView } from "./friends-view";
import { SettingsView, UsernameView, VerifyView } from "./settings-view";

export type PopupView = "home" | "friends" | "settings" | "username" | "verify";

const TITLES: Record<Exclude<PopupView, "home">, string> = {
  friends: "Add friends",
  settings: "Settings",
  username: "Username",
  verify: "Verify",
};

/** How deep each screen sits; moving deeper slides in from the right, moving back from the left. */
const DEPTH: Record<PopupView, number> = { home: 0, friends: 1, settings: 1, username: 2, verify: 3 };

/** Where the header's back arrow goes from each screen. */
const BACK: Record<Exclude<PopupView, "home">, PopupView> = {
  friends: "home",
  settings: "home",
  username: "settings",
  verify: "username",
};

const ITEM =
  "flex h-11 w-full items-center gap-3 rounded-item px-3 text-left text-[15px] text-ink outline-none data-[highlighted]:bg-field";

export default function App() {
  const [view, setViewState] = useState<PopupView>("home");
  const [motion, setMotion] = useState<"" | "view-forward" | "view-back">("");
  const current = useRef<PopupView>("home");
  const setView = (next: PopupView) => {
    if (next === current.current) return;
    setMotion(DEPTH[next] >= DEPTH[current.current] ? "view-forward" : "view-back");
    current.current = next;
    setViewState(next);
  };
  const account = useAccount();
  const settings = useSettings();
  const emailFlow = useEmailFlow();
  const flowLoaded = useStoreLoaded(emailFlowStore);
  const feed = useFeed();
  const active = account.status === "active";
  const pending = active ? (feed.feed?.pending_requests ?? 0) : 0;
  const name = account.status === "active" ? (account.me?.username ?? null) : null;

  // A code step left open when the popup closed brings you back to it.
  const [resumed, setResumed] = useState(false);
  useEffect(() => {
    if (resumed || !flowLoaded) return;
    setResumed(true);
    // Verifying for a new username resumes on that screen; signing back in resumes in settings.
    if (emailFlow) setView(emailFlow.purpose === "verify" ? "verify" : "settings");
  }, [flowLoaded, emailFlow, resumed]);

  useEffect(() => {
    if (active) void refreshMe().catch(() => undefined);
  }, [active]);

  const title = view === "home" ? null : view === "settings" && !active ? "Sign in" : TITLES[view];

  return (
    <div className="relative flex h-[572px] w-[380px] flex-col overflow-hidden bg-ground text-ink">
      <header className="flex h-16 shrink-0 items-center gap-1.5 pr-2.5 pl-3">
        <div className="flex min-w-0 grow items-center gap-2">
          {title === null ? (
            <>
              <Logo size={22} className="ml-1.5" />
              <div className="font-display text-[17px] font-bold">Jamful</div>
            </>
          ) : (
            <>
              <button
                type="button"
                aria-label="Back"
                onClick={() => setView(view === "home" ? "home" : BACK[view])}
                className="flex size-11 items-center justify-center rounded-row text-ink"
              >
                <Back />
              </button>
              <div key={title} className="fade-in font-display text-[17px] font-bold">
                {title}
              </div>
            </>
          )}
        </div>
        <Hint text="Games" side="bottom" delay={350}>
          <button
            type="button"
            aria-label="Games"
            onClick={() => void openLibrary()}
            className="flex size-11 items-center justify-center rounded-row text-ink"
          >
            <Grid />
          </button>
        </Hint>
        <Menu.Root>
          <Menu.Trigger asChild>
            <button
              type="button"
              aria-label="Your status and settings"
              className="relative flex size-11 items-center justify-center rounded-full"
            >
              <Avatar
                name={name}
                size={32}
                status={active ? (settings.invisible ? "away" : "live") : null}
                className="[&>span]:-right-0.5 [&>span]:-bottom-0.5 [&>span]:size-3"
              />
            </button>
          </Menu.Trigger>
          <Menu.Portal>
            <Menu.Content
              align="end"
              sideOffset={4}
              collisionPadding={10}
              className="pop z-50 w-[210px] rounded-menu border border-line bg-raised p-1.5 shadow-pop"
            >
              {active ? (
                <>
                  <Hint side="left" width={136} text="Friends see the liked games you play.">
                    <Menu.Item className={ITEM} onSelect={() => void setInvisible(false)}>
                      <span className="size-2.5 rounded-full bg-live" />
                      <span className="grow">Visible</span>
                      {!settings.invisible ? <Check className="text-amber" /> : null}
                    </Menu.Item>
                  </Hint>
                  <Hint side="left" width={136} text="Friends can't see you playing.">
                    <Menu.Item className={ITEM} onSelect={() => void setInvisible(true)}>
                      <span className="size-2.5 rounded-full border-2 border-muted" />
                      <span className="grow">Invisible</span>
                      {settings.invisible ? <Check className="text-amber" /> : null}
                    </Menu.Item>
                  </Hint>
                  <div aria-hidden="true" className="mx-2 my-1.5 h-px bg-line" />
                  <Menu.Item className={ITEM} onSelect={() => setView("settings")}>
                    Settings
                  </Menu.Item>
                </>
              ) : (
                <Menu.Item className={ITEM} onSelect={() => setView("settings")}>
                  Sign in
                </Menu.Item>
              )}
            </Menu.Content>
          </Menu.Portal>
        </Menu.Root>
      </header>

      <div
        key={view}
        className={cn(
          "flex h-[508px] min-h-0 flex-col",
          motion,
          view === "home" && "overflow-y-auto pb-3 [scrollbar-color:var(--color-line)_transparent] [scrollbar-width:thin]",
        )}
      >
        {view === "home" ? <HomeView pending={pending} onFriends={() => setView("friends")} /> : null}
        {view === "friends" ? <FriendsView /> : null}
        {view === "settings" ? (
          <SettingsView onSignedOut={() => setView("home")} onEditUsername={() => setView("username")} />
        ) : null}
        {view === "username" ? (
          <UsernameView onDone={() => setView("settings")} onVerify={() => setView("verify")} />
        ) : null}
        {view === "verify" ? <VerifyView onDone={() => setView("settings")} /> : null}
      </div>
    </div>
  );
}
