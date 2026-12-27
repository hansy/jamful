import type { ReactNode } from "react";

import { Page } from "#/components/layout";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <Page footer>
      <article className="mx-auto flex w-full max-w-[680px] flex-col gap-7 py-4 text-ink-soft">
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-[32px] leading-10 font-bold text-ink">{title}</h1>
          <p className="text-sm text-muted">Last updated {updated}</p>
        </div>
        {children}
      </article>
    </Page>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t border-line pt-6">
      <h2 className="font-display text-xl font-bold text-ink">{title}</h2>
      <div className="flex flex-col gap-3 leading-7 [&_a]:text-amber [&_a]:underline [&_a]:underline-offset-4 [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}
