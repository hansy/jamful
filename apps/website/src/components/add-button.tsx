import { useEffect, useState } from "react";
import { PRODUCT_METADATA } from "@jamful/shared";

import { STORE_URLS } from "#/lib/site-config";

const CHROME = { label: "Add to Chrome", href: PRODUCT_METADATA.chromeStoreUrl as string };

/** The listing for this browser. Until there is one, the Chrome listing. */
function listingFor(userAgent: string): typeof CHROME {
  if (/Firefox|FxiOS/.test(userAgent)) {
    return STORE_URLS.firefox ? { label: "Add to Firefox", href: STORE_URLS.firefox } : CHROME;
  }
  const safari = /Safari\//.test(userAgent) && !/Chrome|Chromium|CriOS|Edg|OPR|Android/.test(userAgent);
  if (safari && STORE_URLS.safari) return { label: "Add to Safari", href: STORE_URLS.safari };
  return CHROME;
}

export function AddButton() {
  const [listing, setListing] = useState(CHROME);
  useEffect(() => setListing(listingFor(navigator.userAgent)), []);
  return (
    <a
      data-demo-add
      className="inline-flex min-w-48 flex-none justify-center rounded-full bg-ink px-[26px] py-[15px] text-[17px] font-semibold text-white no-underline"
      href={listing.href}
      rel="noopener"
      target="_blank"
    >
      {listing.label}
    </a>
  );
}
