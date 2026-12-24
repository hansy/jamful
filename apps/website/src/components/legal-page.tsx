import type { ReactNode } from "react";

import { Page } from "#/components/page";

export function LegalPage({ title, updated, children }: { title: string; updated: string; children: ReactNode }) {
  return (
    <Page>
      <article className="mx-auto flex w-[min(720px,100%-40px)] flex-col gap-8 py-10">
        <div className="flex flex-col gap-2">
          <h1 className="text-4xl font-bold tracking-tight">{title}</h1>
          <p className="text-sm text-mid">Last updated {updated}</p>
        </div>
        {children}
      </article>
    </Page>
  );
}

export function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3 border-t-2 border-ink pt-6">
      <h2 className="text-xl font-bold">{title}</h2>
      <div className="flex flex-col gap-3 leading-7 [&_a]:underline [&_a]:underline-offset-4 [&_ul]:flex [&_ul]:list-disc [&_ul]:flex-col [&_ul]:gap-2 [&_ul]:pl-5">
        {children}
      </div>
    </section>
  );
}
