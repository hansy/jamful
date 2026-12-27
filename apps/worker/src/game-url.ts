import { ApiError } from "./http";
import { normalizeGameUrl } from "./presence";
import { isPublicHost } from "./usage";

/**
 * The normalized URL of a game someone is on, or `invalid_request`. Private and
 * local addresses are refused, as in usage reports, except under the dev flag.
 */
export function requireGameUrl(raw: unknown, allowInsecureLocal: boolean): string {
  if (typeof raw !== "string" || !raw || raw.length > 4096) {
    throw new ApiError("invalid_request", "url is required.");
  }
  const url = normalizeGameUrl(raw, { allowInsecureLocal });
  if (!url || (!allowInsecureLocal && !isPublicHost(new URL(url).hostname))) {
    throw new ApiError("invalid_request", "url must be an https:// game page.");
  }
  return url;
}
