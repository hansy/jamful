import { createFileRoute } from "@tanstack/react-router";

import { AddButton } from "#/components/add-button";
import { Demo } from "#/components/demo/demo";
import { Page } from "#/components/page";

export const Route = createFileRoute("/")({ component: Home });

function Home() {
  return (
    <Page footerNote="Sample people and chat">
      <div className="mx-auto w-[min(1160px,100%-40px)]">
        <div className="flex flex-wrap items-center justify-between gap-x-[30px] gap-y-[18px] pt-[10px] pb-[30px]">
          <h1 className="text-[clamp(34px,5vw,60px)] leading-[1.04] font-bold tracking-[-.03em] text-balance">
            Hop into tiny web games
          </h1>
          <AddButton />
        </div>
        <Demo />
      </div>
    </Page>
  );
}
