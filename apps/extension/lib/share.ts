/**
 * Keep the old objects where nothing changed. Storage hands out a fresh copy of
 * everything on every change, which would redraw whole lists for one row.
 */
export function keepSame<T>(prev: unknown, next: T): T {
  if (Object.is(prev, next)) return next;
  if (typeof prev !== "object" || typeof next !== "object" || !prev || !next) return next;
  if (Array.isArray(prev) !== Array.isArray(next)) return next;
  return Array.isArray(next) ? (keepList(prev as unknown[], next) as T) : keepFields(prev as Fields, next as Fields) as T;
}

type Fields = Record<string, unknown>;

const idOf = (item: unknown) => (item as { id?: unknown } | null)?.id;

/** Rows are matched by `id` where they have one, so adding one at the top does not touch the rest. */
function keepList(prev: unknown[], next: unknown[]): unknown[] {
  const byId = new Map(prev.map((item) => [idOf(item), item]));
  const out = next.map((item, i) => {
    const id = idOf(item);
    return keepSame(id === undefined ? prev[i] : byId.get(id), item);
  });
  return out.length === prev.length && out.every((item, i) => item === prev[i]) ? prev : out;
}

function keepFields(prev: Fields, next: Fields): Fields {
  const keys = Object.keys(next);
  const out = Object.fromEntries(keys.map((k) => [k, keepSame(prev[k], next[k])]));
  return keys.length === Object.keys(prev).length && keys.every((k) => k in prev && out[k] === prev[k]) ? prev : out;
}
