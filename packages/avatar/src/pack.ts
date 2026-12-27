/** An avatar as the short string the server stores and hands out. */
import { normalize, outfits, type Avatar } from "./catalog";

/** Made on first use: catalog.ts re-exports this file, so its tables may not be ready yet. */
let plainest: Avatar | undefined;
const base = () => (plainest ??= normalize({}));

/** Only what differs from the plainest avatar. Standing still: how someone moves depends on where they are shown. */
export function packAvatar(avatar: Partial<Avatar>): string {
  const plain = base();
  const full = normalize({ ...avatar, move: 0, idle: 0 });
  return JSON.stringify(
    Object.fromEntries(Object.entries(full).filter(([key, value]) => plain[key as keyof Avatar] !== value)),
  );
}

export function unpackAvatar(packed: string | null | undefined): Avatar | null {
  if (!packed) return null;
  try {
    const value = JSON.parse(packed) as unknown;
    if (!value || typeof value !== "object" || Array.isArray(value)) return null;
    return normalize({ ...base(), ...(value as Partial<Avatar>) });
  } catch {
    return null;
  }
}

/** Someone's avatar. Before they have one, always the same made-up one for the same id. */
export function avatarOf(person: { id: string; avatar: string | null }): Avatar {
  const saved = unpackAvatar(person.avatar);
  if (saved) return saved;
  const names = Object.keys(outfits);
  let hash = 2166136261;
  for (const c of person.id) hash = Math.imul(hash ^ c.charCodeAt(0), 16777619) >>> 0;
  return normalize({ ...outfits[names[hash % names.length]!], color: (hash >>> 8) % 10, seed: hash >>> 1, move: 0, idle: 0 });
}

/** For lists and other small places, where people stand with empty hands. */
export function emptyHanded(avatar: Avatar): Avatar {
  return { ...avatar, hand: 0, offhand: 0 };
}
