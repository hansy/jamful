import { useEffect, type ReactNode } from "react";
import { note } from "../../lib/client";
import { ChevronDown, cn, Menu, MenuChoices, SearchIcon } from "../ui";

export type GamesTab = "saved" | "discover";

const TABS: { id: GamesTab; label: string }[] = [
  { id: "saved", label: "Saved" },
  { id: "discover", label: "Discover" },
];

/** The tabs of a full page. */
export function Tabs<T extends string>({
  label,
  tabs,
  tab,
  onTab,
}: {
  label: string;
  tabs: { id: T; label: string }[];
  tab: T;
  onTab: (tab: T) => void;
}) {
  return (
    <nav aria-label={label} className="flex grow gap-5 font-display text-[22px] leading-8 font-bold sm:gap-7 sm:text-[26px]">
      {tabs.map((t) => (
        <button
          key={t.id}
          type="button"
          aria-current={tab === t.id ? "page" : undefined}
          onClick={() => onTab(t.id)}
          className={cn("relative h-11", tab === t.id ? "text-ink" : "text-muted hover:text-ink")}
        >
          {t.label}
          {tab === t.id ? <span className="absolute inset-x-0 -bottom-0.5 h-[3px] rounded-full bg-amber" /> : null}
        </button>
      ))}
    </nav>
  );
}

export function Search({
  on,
  query,
  onQuery,
  className,
}: {
  /** The tab that is searched. */
  on: string;
  query: string;
  onQuery: (query: string) => void;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "flex h-11 min-w-0 items-center gap-2.5 rounded-full bg-surface px-3.5 text-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-amber",
        className,
      )}
    >
      <SearchIcon />
      <input
        type="search"
        aria-label="Search"
        placeholder="Search"
        value={query}
        onChange={(e) => {
          if (!query) note("searched", on);
          onQuery(e.target.value);
        }}
        onKeyDown={(e) => e.key === "Escape" && onQuery("")}
        className="min-w-0 grow border-0 bg-transparent text-[15px] text-ink outline-none placeholder:text-muted [&::-webkit-search-cancel-button]:appearance-none"
      />
    </label>
  );
}

/** The two tabs, then search and sort. `children` sits between them. */
export function Toolbar<S extends string>({
  tab,
  onTab,
  query,
  onQuery,
  sort,
  sorts,
  onSort,
  children,
}: {
  tab: GamesTab;
  onTab: (tab: GamesTab) => void;
  query: string;
  onQuery: (query: string) => void;
  sort: S;
  sorts: { value: S; label: string }[];
  onSort: (sort: S) => void;
  children?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-3">
      <Tabs label="Games" tabs={TABS} tab={tab} onTab={onTab} />
      {children}
      {/* These two stay together: a row of their own until everything fits on one. */}
      <div className="flex w-full gap-3.5 lg:w-auto">
        <Search on={tab} query={query} onQuery={onQuery} className="grow lg:w-[280px]" />
        <Menu
          width={184}
          trigger={
            <button
              type="button"
              aria-label={`Sort: ${sorts.find((s) => s.value === sort)?.label}`}
              className="flex h-11 w-[136px] shrink-0 items-center gap-2 rounded-full bg-surface pr-3 pl-4 text-[15px] data-[state=open]:bg-field sm:w-[178px]"
            >
              <span className="grow truncate text-left">{sorts.find((s) => s.value === sort)?.label}</span>
              <ChevronDown className="text-muted" />
            </button>
          }
        >
          <MenuChoices
            value={sort}
            onChange={(next) => {
              note("sorted", next);
              onSort(next);
            }}
            options={sorts}
          />
        </Menu>
      </div>
    </div>
  );
}

/** Genres in the list, most common first. */
export function genresOf<T>(items: readonly T[], of: (item: T) => readonly string[]): string[] {
  const counts = new Map<string, number>();
  for (const item of items) for (const genre of of(item)) counts.set(genre, (counts.get(genre) ?? 0) + 1);
  return [...counts].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([genre]) => genre);
}

/** One row that scrolls sideways. A genre that leaves the list gives the choice back to All. */
export function Genres({
  genres,
  value,
  onChange,
}: {
  genres: string[];
  value: string | null;
  onChange: (genre: string | null) => void;
}) {
  const gone = value !== null && !genres.includes(value);
  useEffect(() => {
    if (gone) onChange(null);
  }, [gone, onChange]);
  if (!genres.length) return null;

  return (
    // The padding keeps focus rings from being cut off by the scrolling.
    <div role="group" aria-label="Genre" className="-mx-1 -mt-3 -mb-1 flex gap-2 overflow-x-auto p-1 [scrollbar-width:thin]">
      {[null, ...genres].map((genre) => {
        const on = genre === (gone ? null : value);
        return (
          <button
            key={genre ?? ""}
            type="button"
            aria-pressed={on}
            onClick={() => {
              if (genre) note("filtered", "genre");
              onChange(genre);
            }}
            className={cn(
              "h-9 shrink-0 rounded-full px-3.5 text-sm font-medium transition-colors",
              on ? "bg-ink text-ground" : "bg-surface text-ink-soft hover:bg-field",
            )}
          >
            {genre ?? "All"}
          </button>
        );
      })}
    </div>
  );
}
