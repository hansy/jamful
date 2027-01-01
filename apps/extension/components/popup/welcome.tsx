import { useState } from "react";
import { setUsageSharing } from "../../lib/client";
import { SITE_ORIGIN } from "../../lib/build-flags";
import { mayBeInEurope } from "../../lib/europe";
import { Check, KeyButton, Logo, Toaster } from "../ui";
import { useWork } from "./work";

/**
 * The first time the popup opens, until they press the button. Chrome wants collecting data agreed to
 * here rather than in a privacy policy, and in Europe a box that comes ticked is no agreement.
 */
export function Welcome() {
  const [share, setShare] = useState(() => !mayBeInEurope());
  const [busy, run] = useWork();
  return (
    <div className="flex h-full flex-col">
      <main className="flex min-h-0 flex-1 flex-col">
        <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-5">
          <Logo size={76} />
          <h1 className="font-display text-[28px] leading-[34px] font-bold tracking-[-0.02em]">Welcome to Jamful</h1>
        </div>
        <div className="flex gap-3 px-6 pb-6">
          <span className="relative size-6 shrink-0">
            <input
              id="share"
              type="checkbox"
              aria-describedby="share-what"
              checked={share}
              onChange={(e) => setShare(e.target.checked)}
              className="peer block size-6 cursor-pointer appearance-none rounded-[7px] border-2 border-[#8b8b94] checked:border-amber checked:bg-amber"
            />
            <Check
              size={16}
              strokeWidth={3.5}
              className="pointer-events-none absolute inset-1 hidden text-amber-ink peer-checked:block"
            />
          </span>
          <div>
            <label htmlFor="share" className="block cursor-pointer text-[15px] leading-6 font-semibold">
              Help improve Jamful
            </label>
            <p id="share-what" className="mt-0.5 text-[13px] leading-[19px] text-muted [&_b]:font-bold [&_b]:text-ink">
              We collect <b>anonymous</b> data on how players use Jamful, like which games they save and play. We{" "}
              <b>DO NOT</b> collect <b>ANY</b> information about other sites you visit.{" "}
              <a href={`${SITE_ORIGIN}/privacy`} target="_blank" rel="noreferrer" className="text-ink-soft underline underline-offset-2">
                Privacy
              </a>
            </p>
          </div>
        </div>
      </main>
      <div className="shrink-0 bg-surface px-4 pt-3.5 pb-4">
        <KeyButton className="w-full" disabled={busy("start")} onClick={() => void run("start", () => setUsageSharing(share))}>
          Start playing
        </KeyButton>
      </div>
      <Toaster />
    </div>
  );
}
