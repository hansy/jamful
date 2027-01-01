/**
 * The full page. Games: what you saved, and what friends and the people you follow curated.
 * People: your friends, and who you follow.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { note, refreshMe, refreshSaved, refreshSocial } from "../../lib/client";
import { useAccount } from "../../lib/hooks";
import { Brand } from "../../components/games/brand";
import { Discover } from "../../components/games/discover";
import { Saved } from "../../components/games/saved";
import type { GamesTab } from "../../components/games/toolbar";
import { People } from "../../components/people/people";
import { cn, Toaster } from "../../components/ui";
import type { PeopleList } from "../../lib/state";

type Tab = GamesTab | PeopleList;
type Page = "Games" | "People";

const PAGE_OF: Record<Tab, Page> = { saved: "Games", discover: "Games", friends: "People", following: "People" };

function tabFromHash(): Tab {
  const name = location.hash.slice(1);
  return Object.hasOwn(PAGE_OF, name) ? (name as Tab) : "saved";
}

/** The tab is in the address, so a reload keeps it. */
function useTab(): [Tab, (tab: Tab) => void] {
  const [tab, setTab] = useState(tabFromHash);
  useEffect(() => {
    const read = () => setTab(tabFromHash());
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  const choose = useCallback((next: Tab) => {
    history.replaceState(null, "", `#${next}`);
    setTab(next);
  }, []);
  return [tab, choose];
}

/** Ask for news when the page opens and each time it is looked at again. Returns how reading the account's games went. */
function useFresh(signedIn: boolean): "waiting" | "read" | "failed" {
  const [saved, setSaved] = useState<"waiting" | "read" | "failed">("waiting");
  useEffect(() => {
    if (!signedIn) return setSaved("waiting");
    const ask = () => {
      if (document.visibilityState !== "visible") return;
      void refreshSaved().then(
        () => setSaved("read"),
        () => setSaved("failed"),
      );
      // This starts the list of people over, which would lose someone's place far down it.
      if (PAGE_OF[tabFromHash()] === "Games" || window.scrollY === 0) void refreshSocial().catch(() => undefined);
    };
    void refreshMe().catch(() => undefined);
    ask();
    document.addEventListener("visibilitychange", ask);
    window.addEventListener("online", ask);
    return () => {
      document.removeEventListener("visibilitychange", ask);
      window.removeEventListener("online", ask);
    };
  }, [signedIn]);
  return saved;
}

/** Games and People. Each goes back to the tab it was last on. */
function Pages({ tab }: { tab: Tab }) {
  const page = PAGE_OF[tab];
  const last = useRef<Record<Page, Tab>>({ Games: "saved", People: "friends" });
  last.current[page] = tab;
  useEffect(() => {
    document.title = `${page} · Jamful`;
  }, [page]);
  return (
    <nav aria-label="Pages" className="-mr-1.5 ml-auto flex gap-1 sm:mr-0">
      {(["Games", "People"] as const).map((name) => (
        <a
          key={name}
          href={`#${last.current[name]}`}
          draggable={false}
          aria-current={name === page ? "page" : undefined}
          className={cn(
            "flex h-10 items-center rounded-full px-3.5 text-[15px] font-semibold sm:px-4",
            name === page ? "bg-field text-ink" : "text-muted hover:text-ink",
          )}
        >
          {name}
        </a>
      ))}
    </nav>
  );
}

export default function App() {
  const [tab, setTab] = useTab();
  const signedIn = useAccount().status === "active";
  const fresh = useFresh(signedIn);
  useEffect(() => note("screen_opened", tab), [tab]);

  return (
    <main className="min-h-screen px-4 pt-7 pb-20 sm:px-8" data-testid="library-root">
      <div className="mx-auto flex max-w-[1320px] flex-col gap-7">
        <div className="flex items-center">
          <Brand />
          <Pages tab={tab} />
        </div>
        {/* All stay mounted, so searches and filters are still there. */}
        <Saved tab="saved" onTab={setTab} hidden={tab !== "saved"} account={signedIn ? fresh : null} />
        <Discover tab="discover" onTab={setTab} hidden={tab !== "discover"} />
        <People list="friends" onTab={setTab} hidden={tab !== "friends"} />
        <People list="following" onTab={setTab} hidden={tab !== "following"} />
      </div>
      <Toaster page />
    </main>
  );
}
