/** What the page is shown on, known only in the browser. */
import { useEffect, useState, useSyncExternalStore } from "react";
import { PRODUCT_METADATA } from "@jamful/shared";

import { STORE_URLS } from "#/lib/site-config";

export type Listing = { browser: string; label: string; href: string };

const listingOn = (browser: string, href: string): Listing => ({ browser, label: `Add to ${browser}`, href });

const CHROME = listingOn("Chrome", PRODUCT_METADATA.chromeStoreUrl);

/** The listing for this browser (until there is one, Chrome's), or none on a phone. */
function listingFor(userAgent: string): Listing | null {
  if (/Android|iPhone|iPad|iPod|Mobile/i.test(userAgent)) return null;
  if (/Firefox/.test(userAgent) && STORE_URLS.firefox) return listingOn("Firefox", STORE_URLS.firefox);
  const safari = /Safari\//.test(userAgent) && !/Chrome|Chromium|Edg|OPR/.test(userAgent);
  if (safari && STORE_URLS.safari) return listingOn("Safari", STORE_URLS.safari);
  return CHROME;
}

export function useListing(): Listing | null {
  const [listing, setListing] = useState<Listing | null>(null);
  useEffect(() => setListing(listingFor(navigator.userAgent)), []);
  return listing;
}

const NARROW = "(max-width: 639px)";

export function useNarrow(): boolean {
  return useSyncExternalStore(
    (changed) => {
      const media = matchMedia(NARROW);
      media.addEventListener("change", changed);
      return () => media.removeEventListener("change", changed);
    },
    () => matchMedia(NARROW).matches,
    () => false,
  );
}
