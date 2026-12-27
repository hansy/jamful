import { Logo } from "../ui";

/** The mark and the name at the top of the full pages. */
export function Brand() {
  return (
    <div className="flex items-center gap-3">
      <Logo size={28} />
      <span className="font-display text-[22px] leading-[33px] font-bold">Jamful</span>
    </div>
  );
}
