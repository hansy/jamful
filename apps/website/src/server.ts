import handler, { createServerEntry } from "@tanstack/react-start/server-entry";

import { PRIVATE_PAGE_HEADERS } from "#/lib/private-headers";
import { NOT_FOUND_PATH, isMalformedPath, stripScripts } from "#/lib/unsafe-path";

type HandlerArgs = Parameters<typeof handler.fetch>;

/**
 * On every answer: no page may be shown inside another, where its buttons could be pressed
 * unawares. Static files get the same from `public/_headers`.
 */
function secured(response: Response): Response {
  const headers = new Headers(response.headers);
  headers.set("Content-Security-Policy", "frame-ancestors 'none'");
  headers.set("X-Frame-Options", "DENY");
  headers.set("X-Content-Type-Options", "nosniff");
  // Private pages say `no-referrer`, which stays.
  if (!headers.has("Referrer-Policy")) headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

/**
 * Custom server entry (picked up automatically by TanStack Start from
 * `src/server.ts`). It only intercepts paths that would make the router
 * redirect to itself forever, carry invalid percent-encoding (which Start
 * answers with a bare 400), or carry control characters; see
 * `lib/unsafe-path.ts`.
 */
export default createServerEntry({
  async fetch(...args: HandlerArgs) {
    return secured(await answer(...args));
  },
});

async function answer(...args: HandlerArgs): Promise<Response> {
  const [request, ...rest] = args;
  const url = new URL(request.url);

  if (
    (request.method === "GET" || request.method === "HEAD") &&
    isMalformedPath(url.pathname)
  ) {
    const fallback = new Request(new URL(NOT_FOUND_PATH, url.origin), {
      method: "GET",
      headers: request.headers,
    });
    const rendered = await handler.fetch(fallback, ...(rest as []));
    const html = stripScripts(await rendered.text());
    const headers = new Headers({
      "Content-Type": rendered.headers.get("Content-Type") ?? "text/html; charset=utf-8",
      ...PRIVATE_PAGE_HEADERS,
    });
    return new Response(request.method === "HEAD" ? null : html, { status: 404, headers });
  }

  return handler.fetch(...args);
}
