/**
 * Jamful beside a game: the popup and the side panel are this same app.
 * Data comes only from lib/client.ts (actions) and lib/hooks.ts (live state).
 */
import { useEffect, useRef, useState } from "react";
import type { Me } from "@jamful/shared";
import { refreshMe } from "../../lib/client";
import { useAccount, useEmailFlow, useFriendsWithPresence } from "../../lib/hooks";
import { Friends } from "./friends";
import { Home } from "./home";
import { Screen } from "./screen";
import { Settings } from "./settings";
import { SignUp } from "./sign-up";
import type { Surface } from "./top-bar";
import { Username } from "./username";

type View = "home" | "friends" | "settings" | "sign-up" | "new-username" | "username";

export function JamApp({ surface }: { surface: Surface }) {
  const [view, setView] = useState<View>("home");
  const account = useAccount();
  const signedIn = account.status === "active";
  const flow = useEmailFlow();
  // Loads friends, so they can be told apart on stage.
  useFriendsWithPresence();
  useEffect(() => {
    if (signedIn) void refreshMe().catch(() => undefined);
  }, [signedIn]);

  // A code step left open when the popup closed brings you back to it.
  const resumed = useRef(false);
  useEffect(() => {
    if (resumed.current || !flow) return;
    resumed.current = true;
    if (!signedIn) setView("sign-up");
  }, [flow, signedIn]);

  const home = () => setView("home");
  const signUp = () => setView("sign-up");
  const signedUp = (me: Me) => setView(me.username_is_generated ? "new-username" : "home");

  // Back on the home screen, the focus returns to where the screens are opened from.
  const root = useRef<HTMLDivElement>(null);
  const was = useRef(view);
  useEffect(() => {
    if (view === "home" && was.current !== "home") root.current?.querySelector<HTMLElement>("[data-menu]")?.focus();
    was.current = view;
  }, [view]);

  return (
    <div ref={root} className="jam" data-testid="popup-root">
      {/* Stays mounted behind the other screens, so looking at them does not leave the room. */}
      <div className="contents" hidden={view !== "home"}>
        <Home
          surface={surface}
          onSignUp={signUp}
          onFriends={() => setView("friends")}
          onSettings={() => setView("settings")}
        />
      </div>
      {view === "home" ? null : view === "friends" ? (
        <Screen key={view} title="Friends" onBack={home}>
          <Friends onSignUp={signUp} />
        </Screen>
      ) : view === "settings" ? (
        <Screen key={view} title="Settings" onBack={home}>
          <Settings onSignUp={signUp} onUsername={() => setView("username")} />
        </Screen>
      ) : view === "sign-up" ? (
        <Screen key={view} title="Sign up" onBack={home}>
          <SignUp onSignedIn={signedUp} />
        </Screen>
      ) : view === "new-username" ? (
        <Screen key={view} title="Username" onBack={home}>
          <Username skippable onDone={home} />
        </Screen>
      ) : (
        <Screen key={view} title="Username" onBack={() => setView("settings")}>
          <Username onDone={() => setView("settings")} />
        </Screen>
      )}
    </div>
  );
}
