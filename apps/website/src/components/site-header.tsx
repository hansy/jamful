import { Link } from "@tanstack/react-router";

import { Character } from "#/components/character";

export function SiteHeader() {
  return (
    <header className="mx-auto flex h-[66px] w-[min(1160px,100%-40px)] flex-none items-center">
      <Link to="/" className="inline-flex min-h-11 items-center gap-[9px] text-lg font-bold">
        <Character seed={null} className="[&>svg]:h-[30px] [&>svg]:w-[26px]" />
        Jamful
      </Link>
    </header>
  );
}
