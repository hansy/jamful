/** For pages that stay out of search, caches and referrers: the end of a sign-in, and addresses that are nothing. */
export const PRIVATE_PAGE_HEADERS: Record<string, string> = {
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
  "Cache-Control": "no-store",
};
