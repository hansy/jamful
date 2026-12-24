/**
 * Auxiliary servers for the Jamful E2E suite, run with Bun as one child process:
 *
 * 1. API proxy (127.0.0.1:API_PORT, the origin the E2E extension is built against).
 *    Forwards to the real `wrangler dev` worker, records every request (method, path,
 *    headers that matter, body) and can inject faults:
 *      GET  /__e2e/log?since=<seq>   -> { seq, entries: [...] }
 *      POST /__e2e/mode {mode}       -> "pass" | "down" (socket reset) | "error500" | "ratelimit"
 *      POST /__e2e/clear             -> clears the log
 * 2. Game site (127.0.0.1:GAME_PORT, reached as http://localhost:GAME_PORT and
 *    http://127.0.0.1:GAME_PORT). Pages under /games/<slug> with a title and favicon.
 * 3. TLS front for the website (127.0.0.1:SITE_TLS_PORT). Chromium maps
 *    jamful.localhost to it with --host-resolver-rules, so the invite page is served
 *    on the real https://jamful.localhost origin that externally_connectable matches.
 */

const env = process.env;
const API_PORT = Number(env.E2E_API_PORT ?? 8787);
const UPSTREAM = env.E2E_API_UPSTREAM ?? "http://127.0.0.1:8790";
const GAME_PORT = Number(env.E2E_GAME_PORT ?? 4510);
const SITE_TLS_PORT = Number(env.E2E_SITE_TLS_PORT ?? 8443);
const SITE_UPSTREAM = env.E2E_SITE_UPSTREAM ?? "http://127.0.0.1:3100";
const TLS_CERT = env.E2E_TLS_CERT;
const TLS_KEY = env.E2E_TLS_KEY;

type LogEntry = {
  seq: number;
  at: number;
  method: string;
  path: string;
  origin: string | null;
  auth: string | null;
  body: string | null;
  status: number | null;
};

let seq = 0;
let log: LogEntry[] = [];
let mode: "pass" | "down" | "error500" | "ratelimit" = "pass";

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), { status, headers: { "content-type": "application/json" } });

type Pipe = { url: string; protocols: string[]; origin: string; up?: WebSocket };

Bun.serve<Pipe>({
  hostname: "127.0.0.1",
  port: API_PORT,
  idleTimeout: 60,
  async fetch(req, server) {
    const url = new URL(req.url);
    if (url.pathname.startsWith("/__e2e/")) {
      if (url.pathname === "/__e2e/log") {
        const since = Number(url.searchParams.get("since") ?? 0);
        return json({ seq, mode, entries: log.filter((e) => e.seq > since) });
      }
      if (url.pathname === "/__e2e/clear") {
        log = [];
        return json({ seq });
      }
      if (url.pathname === "/__e2e/mode" && req.method === "POST") {
        const body = (await req.json()) as { mode: typeof mode };
        mode = body.mode;
        return json({ mode });
      }
      return json({ error: "no such control route" }, 404);
    }

    if (req.headers.get("upgrade")?.toLowerCase() === "websocket" && mode === "pass") {
      const protocols = (req.headers.get("sec-websocket-protocol") ?? "").split(",").map((p) => p.trim());
      const data = { url: UPSTREAM.replace("http", "ws") + url.pathname + url.search, protocols, origin: req.headers.get("origin") ?? "" };
      if (server.upgrade(req, { data, headers: { "Sec-WebSocket-Protocol": "jamful" } })) return undefined;
    }

    const body = req.method === "GET" || req.method === "HEAD" ? null : await req.text();
    const entry: LogEntry = {
      seq: ++seq,
      at: Date.now(),
      method: req.method,
      path: url.pathname + url.search,
      origin: req.headers.get("origin"),
      auth: req.headers.get("authorization"),
      body,
      status: null,
    };
    log.push(entry);
    if (log.length > 5000) log = log.slice(-4000);

    if (req.method !== "OPTIONS") {
      if (mode === "down") {
        // Simulate the API being unreachable: drop the connection.
        entry.status = -1;
        server.timeout(req, 1);
        return new Promise<Response>(() => {
          /* never resolves; the idle timeout kills the socket */
        });
      }
      if (mode === "error500") {
        entry.status = 500;
        return new Response(JSON.stringify({ error: "internal_error", message: "Injected failure." }), {
          status: 500,
          headers: {
            "content-type": "application/json",
            "access-control-allow-origin": req.headers.get("origin") ?? "*",
          },
        });
      }
      if (mode === "ratelimit") {
        entry.status = 429;
        return new Response(JSON.stringify({ error: "rate_limited", message: "Too many attempts. Try again later." }), {
          status: 429,
          headers: {
            "content-type": "application/json",
            "retry-after": "30",
            "access-control-allow-origin": req.headers.get("origin") ?? "*",
            "access-control-expose-headers": "Retry-After",
          },
        });
      }
    }

    const headers = new Headers(req.headers);
    headers.delete("host");
    try {
      const res = await fetch(UPSTREAM + url.pathname + url.search, {
        method: req.method,
        headers,
        body,
        redirect: "manual",
      });
      entry.status = res.status;
      const out = new Headers(res.headers);
      out.delete("content-encoding");
      out.delete("content-length");
      return new Response(await res.arrayBuffer(), { status: res.status, headers: out });
    } catch (error) {
      entry.status = 502;
      return json({ error: "internal_error", message: `proxy: ${String(error)}` }, 502);
    }
  },
  websocket: {
    open(ws) {
      const { url, protocols, origin } = ws.data;
      const up = new WebSocket(url, { protocols, headers: { Origin: origin } } as never);
      ws.data.up = up;
      up.onmessage = (e) => ws.send(e.data as string);
      up.onclose = () => ws.close();
    },
    message(ws, data) {
      ws.data.up?.send(data);
    },
    close(ws) {
      ws.data.up?.close();
    },
  },
});

/* ---------------- game site ---------------- */

const FAVICON_SVG = (color: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16"><rect width="16" height="16" rx="3" fill="${color}"/></svg>`;

const GAMES: Record<string, { title: string; color: string; icon?: string }> = {
  datafav: {
    title: "Data Favicon Game",
    color: "#0891b2",
    icon: "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3E%3Crect width='16' height='16' fill='%230891b2'/%3E%3C/svg%3E",
  },
  htmlfav: {
    title: "HTML Favicon Game",
    color: "#be123c",
    icon: "data:text/html,%3Cscript%3Ealert(1)%3C/script%3E",
  },
  alpha: { title: "Alpha Blaster", color: "#e11d48" },
  beta: { title: "Beta Puzzle", color: "#2563eb" },
  gamma: { title: "Gamma Racer", color: "#16a34a" },
  delta: { title: "Delta Dungeon", color: "#9333ea" },
  long: {
    title:
      "The Extremely Long Named Incremental Clicker Adventure Deluxe Edition: Remastered Director's Cut",
    color: "#ea580c",
  },
};

function gamePage(slug: string, path: string): Response {
  const game = GAMES[slug];
  if (!game) return new Response("not found", { status: 404 });
  const html = `<!doctype html><html><head><meta charset="utf-8"><title>${game.title}</title>
<link rel="icon" href="${game.icon ?? `/favicon/${slug}.svg`}"></head>
<body style="background:${game.color};color:#fff;font:20px sans-serif">
<h1 id="title">${game.title}</h1><p id="path">${path}</p><canvas width="300" height="150"></canvas>
</body></html>`;
  return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
}

Bun.serve({
  hostname: "127.0.0.1",
  port: GAME_PORT,
  fetch(req) {
    const url = new URL(req.url);
    const fav = url.pathname.match(/^\/favicon\/([a-z]+)\.svg$/);
    if (fav) {
      const game = GAMES[fav[1]!];
      return new Response(FAVICON_SVG(game?.color ?? "#888"), { headers: { "content-type": "image/svg+xml" } });
    }
    const m = url.pathname.match(/^\/games\/([a-z]+)(\/.*)?$/);
    if (m) return gamePage(m[1]!, url.pathname);
    if (url.pathname === "/" || url.pathname === "/blank") {
      return new Response("<!doctype html><title>Not a game</title><p>Plain page</p>", {
        headers: { "content-type": "text/html" },
      });
    }
    return new Response("not found", { status: 404 });
  },
});

/* ---------------- TLS front for the website ---------------- */

if (TLS_CERT && TLS_KEY) {
  Bun.serve({
    hostname: "127.0.0.1",
    port: SITE_TLS_PORT,
    tls: { cert: Bun.file(TLS_CERT), key: Bun.file(TLS_KEY) },
    idleTimeout: 120,
    async fetch(req) {
      const url = new URL(req.url);
      const headers = new Headers(req.headers);
      headers.set("host", new URL(SITE_UPSTREAM).host);
      headers.set("x-forwarded-host", "jamful.localhost");
      headers.set("x-forwarded-proto", "https");
      try {
        const res = await fetch(SITE_UPSTREAM + url.pathname + url.search, {
          method: req.method,
          headers,
          body: req.method === "GET" || req.method === "HEAD" ? undefined : await req.arrayBuffer(),
          redirect: "manual",
        });
        const out = new Headers(res.headers);
        out.delete("content-encoding");
        out.delete("content-length");
        return new Response(await res.arrayBuffer(), { status: res.status, headers: out });
      } catch (error) {
        return new Response(`site proxy error: ${String(error)}`, { status: 502 });
      }
    },
  });
}

console.log(`[aux] api proxy :${API_PORT} -> ${UPSTREAM}; games :${GAME_PORT}; site tls :${SITE_TLS_PORT}`);
