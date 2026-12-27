import { isReportableUrl, presenceUrl } from "@jamful/extension-core";
import { IS_DEV_BUILD } from "./build-flags";

/** The server takes this address: https, public and not too long. A local dev server also takes local games. */
export function isSendable(url: string): boolean {
  if (presenceUrl(url) !== url) return false;
  return isReportableUrl(url) || (IS_DEV_BUILD && /^http:\/\/(localhost|127\.0\.0\.1)(:|\/|$)/.test(url));
}
