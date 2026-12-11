/** Shared by `/add/$code` and `/add`: the invite code is a bearer secret. */
export const INVITE_RESPONSE_HEADERS: Record<string, string> = {
  "Referrer-Policy": "no-referrer",
  "X-Robots-Tag": "noindex, nofollow",
  "Cache-Control": "no-store",
};

export const INVITE_HEAD_META = [
  { title: "Friend invite · Jamful" },
  { name: "referrer", content: "no-referrer" },
  { name: "robots", content: "noindex,nofollow" },
];
