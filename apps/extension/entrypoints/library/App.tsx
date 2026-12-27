/** The games page: what you saved, and what friends and the people you follow curated. */
import { useCallback, useEffect, useState } from "react";
import { refreshMe, refreshSaved, refreshSocial } from "../../lib/client";
import { useAccount } from "../../lib/hooks";
import { Brand } from "../../components/games/brand";
import { Discover } from "../../components/games/discover";
import { Saved } from "../../components/games/saved";
import type { Tab } from "../../components/games/toolbar";
import { Toaster } from "../../components/ui";

const tabFromHash = (): Tab => (location.hash === "#discover" ? "discover" : "saved");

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
      void refreshSocial().catch(() => undefined);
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

export default function App() {
  const [tab, setTab] = useTab();
  const signedIn = useAccount().status === "active";
  const fresh = useFresh(signedIn);

  return (
    <main className="min-h-screen px-4 pt-7 pb-20 sm:px-8" data-testid="library-root">
      <div className="mx-auto flex max-w-[1320px] flex-col gap-7">
        <Brand />
        <Saved tab={tab} onTab={setTab} hidden={tab !== "saved"} account={signedIn ? fresh : null} />
        <Discover tab={tab} onTab={setTab} hidden={tab !== "discover"} />
      </div>
      <Toaster page />
    </main>
  );
}
