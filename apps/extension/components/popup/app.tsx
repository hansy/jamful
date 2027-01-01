import { useCallback, useEffect, useRef, useState } from "react";
import { allowSharing, cancelSignIn, note } from "../../lib/client";
import { useAccount, useEmailFlow, useHere, useSquad } from "../../lib/hooks";
import { hasSignedUp } from "../../lib/state";
import { cn, dismissToast, toast, toastFailure, Toaster } from "../ui";
import { AddFriends } from "./friends";
import { Header } from "./header";
import { Home } from "./home";
import { Settings } from "./settings";
import { OtherAccount, SignUp } from "./sign-up";
import type { Start } from "./start";
import { Username } from "./username";
import { showError } from "./work";

export type Screen = "home" | "friends" | "sign-up" | "atproto" | "username" | "settings";
export type Go = (screen: Exclude<Screen, "home">) => void;

const TITLES: Record<Exclude<Screen, "home">, string> = {
  friends: "Add friends",
  "sign-up": "Create Jamful account",
  atproto: "AT Protocol",
  username: "Username",
  settings: "Settings",
};

/** Where to wait no longer for what the tab is on, in ms. */
const HERE_LATE_MS = 400;

type Entry = {
  screen: Screen;
  /** `data-opens` of the button that led on from here. It gets the focus back. */
  left?: string;
};

export function App({ start }: { start: Promise<Start> }) {
  const [first, setFirst] = useState<Start | null>(null);
  const [path, setPath] = useState<Entry[]>([{ screen: "home" }]);
  const [moved, setMoved] = useState<"forward" | "back" | null>(null);
  const account = useAccount();
  const signedIn = account.status === "active";
  const signedUp = hasSignedUp(account);
  const { me } = account;
  const flow = useEmailFlow();
  const squad = useSquad();
  const here = useHere();
  const [late, setLate] = useState(false);
  const [created, setCreated] = useState(false);
  const { screen } = path.at(-1)!;

  useEffect(() => {
    void start.then((found) => {
      setFirst(found);
      setCreated(found.created);
      if (found.error) toastFailure(found.error);
      // They may have gone somewhere already.
      if (found.path.length > 1) setPath(found.path.map((s) => ({ screen: s })));
    });
    const timer = setTimeout(() => setLate(true), HERE_LATE_MS);
    return () => clearTimeout(timer);
  }, [start]);

  useEffect(() => note("popup_opened"), []);
  useEffect(() => {
    if (screen !== "home") note("screen_opened", screen);
  }, [screen]);

  const go = useCallback<Go>((next) => {
    const left = document.activeElement?.closest<HTMLElement>("[data-opens]")?.dataset.opens ?? "menu";
    // It was about the screen that is left.
    dismissToast();
    setMoved("forward");
    setPath((was) => {
      const at = was.findIndex((entry) => entry.screen === next);
      if (at >= 0) return was.slice(0, at + 1);
      return [...was.slice(0, -1), { ...was.at(-1)!, left }, { screen: next }];
    });
  }, []);

  const atCode = screen === "sign-up" && flow != null;
  const back = useCallback(() => {
    // From the code to the address it was sent to.
    if (atCode) return void cancelSignIn().catch(showError);
    dismissToast();
    setMoved("back");
    setPath((was) => (was.length > 1 ? was.slice(0, -1) : was));
  }, [atCode]);

  /** The one way to Add friends, where an account is made if there is none. */
  const openFriends = useCallback(() => void allowSharing().then(() => go("friends"), showError), [go]);

  // Signing in, out, or being signed out leaves the screens that were about that.
  const nameless = signedUp && !!me?.username_is_generated;
  const before = useRef({ signedIn, signedUp });
  useEffect(() => {
    if (!first) return;
    const was = before.current;
    before.current = { signedIn, signedUp };
    if (nameless) return setPath([{ screen: "home" }, { screen: "username" }]);
    const over: Screen[] =
      signedUp && !was.signedUp ? ["sign-up"] : !signedIn && was.signedIn ? ["friends", "username", "settings"] : [];
    setPath((path) => (path.some((entry) => over.includes(entry.screen)) ? [{ screen: "home" }] : path));
  }, [first, signedIn, signedUp, nameless]);

  // Said once they are on Home, after picking a username if they had to.
  const arrived = created && signedUp && !nameless && screen === "home";
  useEffect(() => {
    if (!arrived) return;
    setCreated(false);
    toast("Account created.");
  }, [arrived]);

  // Bluesky was added in a tab while this stayed open.
  const bluesky = me?.verified.bluesky ?? null;
  useEffect(() => {
    if (bluesky && screen === "atproto") back();
  }, [bluesky, screen, back]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // A sheet or menu has taken it when it was for them. On Home the browser closes the popup.
      if (e.key !== "Escape" || e.defaultPrevented || e.isComposing || screen === "home") return;
      e.preventDefault();
      back();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [screen, back]);

  // A field that focuses itself keeps the focus.
  const body = useRef<HTMLElement>(null);
  const { left } = path.at(-1)!;
  useEffect(() => {
    if (!moved || body.current?.contains(document.activeElement)) return;
    const opener = moved === "back" && left ? document.querySelector<HTMLElement>(`[data-opens="${left}"]`) : null;
    (opener ?? document.getElementById("title"))?.focus();
  }, [screen, moved, left, atCode]);

  return (
    <div className="flex h-full flex-col">
      <Header
        me={me}
        signedIn={signedIn}
        signedUp={signedUp}
        inSquad={signedIn && squad.squad != null}
        title={screen === "home" ? null : TITLES[screen]}
        onBack={back}
        go={go}
      />
      <main
        ref={body}
        key={screen}
        className={cn(
          "flex min-h-0 flex-1 flex-col",
          moved === "forward" && "view-forward",
          moved === "back" && "view-back",
        )}
      >
        {screen === "home" ? (
          <Home ready={first != null && (here != null || late)} here={here} me={me} signedIn={signedIn} squad={squad} onAddFriend={openFriends} />
        ) : (
          <div className="scroll min-h-0 flex-1 overflow-y-auto">
            <div className="flex flex-col gap-[22px] px-4 pt-1 pb-4">
              {screen === "friends" ? <AddFriends me={me} /> : null}
              {screen === "sign-up" ? <SignUp go={go} onCreated={() => setCreated(true)} /> : null}
              {screen === "atproto" ? <OtherAccount /> : null}
              {screen === "username" && me ? <Username me={me} onDone={back} /> : null}
              {screen === "settings" ? <Settings me={me} go={go} /> : null}
            </div>
          </div>
        )}
      </main>
      <Toaster back={screen !== "home"} />
    </div>
  );
}
