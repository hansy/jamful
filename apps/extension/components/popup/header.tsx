import type { Me } from "@jamful/shared";
import { leaveSquad, openGames, openProfile, setInvisible, signOut } from "../../lib/client";
import { useSettings } from "../../lib/hooks";
import { Back, Grid, IconButton, Logo, Menu, MenuChoices, MenuIcon, MenuItem, MenuSeparator } from "../ui";
import type { Go } from "./app";
import { showError, useWork } from "./work";

/** The bar at the top of every screen. `title` and `onBack` are for the screens after Home. */
export function Header({
  me,
  signedIn,
  inSquad,
  title,
  onBack,
  go,
}: {
  me: Me | null;
  signedIn: boolean;
  inSquad: boolean;
  title: string | null;
  onBack: () => void;
  go: Go;
}) {
  const { invisible } = useSettings();
  const [, run] = useWork();
  return (
    <header className={`flex h-16 shrink-0 items-center gap-2 pr-2.5 ${title ? "pl-3" : "pl-[18px]"}`}>
      {title ? (
        <IconButton aria-label="Back" onClick={onBack}>
          <Back />
        </IconButton>
      ) : (
        <Logo />
      )}
      {/* Focus comes here on arriving at a screen without a field to fill in. */}
      <h1 id="title" tabIndex={-1} className="min-w-0 flex-1 truncate font-display text-[17px] font-bold outline-none">
        {title ?? "Jamful"}
      </h1>
      <div className="flex">
        <IconButton aria-label="Games" onClick={() => void openGames().catch(showError)}>
          <Grid />
        </IconButton>
        <Menu
          trigger={
            <IconButton aria-label="Menu" data-opens="menu">
              <MenuIcon status={signedIn ? (invisible ? "hidden" : "visible") : null} />
            </IconButton>
          }
        >
          {signedIn ? (
            <>
              <MenuChoices
                value={invisible ? "hidden" : "visible"}
                onChange={(next) => void run("status", () => setInvisible(next === "hidden"))}
                options={[
                  { value: "visible", label: "Visible", dot: "live", hint: "Friends see when you play your curated games." },
                  { value: "hidden", label: "Hidden", dot: "ring", hint: "Friends can't see you playing." },
                ]}
              />
              <MenuSeparator />
              {me ? (
                <MenuItem onSelect={() => void openProfile(me.username).catch(showError)}>Profile</MenuItem>
              ) : null}
            </>
          ) : (
            <MenuItem onSelect={() => go("sign-up")}>Sign up</MenuItem>
          )}
          <MenuItem onSelect={() => go("settings")}>Settings</MenuItem>
          {inSquad ? (
            <>
              <MenuSeparator />
              <MenuItem onSelect={() => void run("leave", leaveSquad)}>Leave squad</MenuItem>
            </>
          ) : null}
          {signedIn ? (
            <>
              <MenuSeparator />
              <MenuItem onSelect={() => void run("sign-out", signOut)}>Sign out</MenuItem>
            </>
          ) : null}
        </Menu>
      </div>
    </header>
  );
}
