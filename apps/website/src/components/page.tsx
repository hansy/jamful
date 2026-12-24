import type { ReactNode } from "react";

import { SiteFooter } from "#/components/site-footer";
import { SiteHeader } from "#/components/site-header";

/** Header, content and footer of every page. */
export function Page({ children, footerNote }: { children: ReactNode; footerNote?: string }) {
  return (
    <div className="flex min-h-screen flex-col overflow-x-clip">
      <SiteHeader />
      <main className="flex flex-1 flex-col">{children}</main>
      <SiteFooter note={footerNote} />
    </div>
  );
}
