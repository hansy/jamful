/**
 * Guards against a TanStack Router server-side redirect loop.
 *
 * On the server, the router decodes the request path and rebuilds it with
 * `encodePathLikeUrl`, which re-encodes only whitespace and non-ASCII. If the
 * rebuilt href differs from the request, it answers 307 to the rebuilt href.
 * For `"`, `<`, `>`, `^`, `` ` ``, `{` and `}` the rebuilt href contains the
 * raw character, the browser percent-encodes it again (WHATWG path
 * percent-encode set), and the next request is identical: an endless loop.
 *
 * Paths containing those escapes are never valid on this site, so the server
 * entry answers them (and the other malformed paths below) with a styled 404
 * page instead of handing them to the router.
 */
const UNROUNDTRIPPABLE_ESCAPE = /%(?:22|3C|3E|5E|60|7B|7D)/i;

export function hasUnroundtrippableEscape(pathname: string): boolean {
  return UNROUNDTRIPPABLE_ESCAPE.test(pathname);
}

/**
 * Invalid percent-encoding (`%FF`, `%zz`, a lone `%`). Start's H3 layer calls
 * `decodeURI` on the path and answers a bare, unstyled 400 when it throws.
 */
export function hasInvalidPercentEncoding(pathname: string): boolean {
  try {
    decodeURI(pathname);
    return false;
  } catch {
    return true;
  }
}

/**
 * Escaped control characters. The router silently strips them from path
 * segments (`/add/x%0Ay` becomes code `xy`, `/gu%0As` a profile), so they are
 * rejected before the router sees them.
 */
const CONTROL_ESCAPE = /%(?:[01][0-9A-F]|7F)/i;

function isInvitePath(pathname: string): boolean {
  return /^\/add(?:\/|$)/i.test(pathname);
}

/** Paths the server entry answers with a styled 404 instead of the router. */
export function isMalformedPath(pathname: string): boolean {
  return (
    hasUnroundtrippableEscape(pathname) ||
    hasInvalidPercentEncoding(pathname) ||
    CONTROL_ESCAPE.test(pathname)
  );
}

/** Route to render instead: the invite not-found page or the site 404. */
export function fallbackPathFor(pathname: string): string {
  // Two segments: a single one would be someone's profile.
  return isInvitePath(pathname) ? "/add" : "/_/404";
}

/**
 * Removes scripts and module preloads so a page rendered for a different
 * path is served as static HTML and never hydrates against the wrong URL.
 */
export function stripScripts(html: string): string {
  return html
    .replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, "")
    .replace(/<link\b[^>]*rel="modulepreload"[^>]*>/gi, "");
}

export { INVITE_RESPONSE_HEADERS as NOT_FOUND_PAGE_HEADERS } from "#/lib/invite-route";
