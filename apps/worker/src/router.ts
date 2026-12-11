/** A tiny method + path router. Patterns use `:name` segments, e.g. `/v2/friends/:userId`. */

export type RouteContext = {
  request: Request;
  env: Env;
  ctx: ExecutionContext;
  url: URL;
  params: Record<string, string>;
};

export type RouteHandler = (c: RouteContext) => Promise<Response> | Response;

type Route = {
  method: string;
  regex: RegExp;
  keys: string[];
  handler: RouteHandler;
};

export class Router {
  private readonly routes: Route[] = [];

  on(method: string, pattern: string, handler: RouteHandler): this {
    const keys: string[] = [];
    const source = pattern
      .split("/")
      .map((segment) => {
        if (segment.startsWith(":")) {
          keys.push(segment.slice(1));
          return "([^/]+)";
        }
        return segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      })
      .join("/");
    this.routes.push({ method, regex: new RegExp(`^${source}$`), keys, handler });
    return this;
  }

  get(pattern: string, handler: RouteHandler): this {
    return this.on("GET", pattern, handler);
  }
  post(pattern: string, handler: RouteHandler): this {
    return this.on("POST", pattern, handler);
  }
  put(pattern: string, handler: RouteHandler): this {
    return this.on("PUT", pattern, handler);
  }
  patch(pattern: string, handler: RouteHandler): this {
    return this.on("PATCH", pattern, handler);
  }
  delete(pattern: string, handler: RouteHandler): this {
    return this.on("DELETE", pattern, handler);
  }

  /** Returns the matching handler with params, or null. */
  match(method: string, path: string): { handler: RouteHandler; params: Record<string, string> } | null {
    for (const route of this.routes) {
      if (route.method !== method) continue;
      const match = route.regex.exec(path);
      if (!match) continue;
      const params: Record<string, string> = {};
      route.keys.forEach((key, index) => {
        try {
          params[key] = decodeURIComponent(match[index + 1] ?? "");
        } catch {
          params[key] = match[index + 1] ?? "";
        }
      });
      return { handler: route.handler, params };
    }
    return null;
  }
}
