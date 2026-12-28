import { USERNAME_PATTERN, type UsernameUnavailableReason } from "@jamful/shared";

/** Same lists as migrations/0002_social_v2.sql. Keep them all `[a-z]+`. */
export const USERNAME_ADJECTIVES = [
  "swift", "brave", "calm", "clever", "cosmic", "crisp", "daring", "eager",
  "fancy", "gentle", "happy", "jolly", "keen", "lively", "lucky", "mellow",
  "mighty", "nimble", "noble", "plucky", "quick", "quiet", "rapid", "sunny",
  "sly", "snappy", "steady", "sturdy", "tidy", "witty", "zesty", "bold",
] as const;

export const USERNAME_NOUNS = [
  "otter", "falcon", "panda", "tiger", "koala", "badger", "beaver", "bison",
  "cobra", "crane", "dingo", "eagle", "ferret", "gecko", "heron", "ibis",
  "jaguar", "lemur", "lynx", "marmot", "newt", "ocelot", "owl", "puffin",
  "quokka", "raven", "salmon", "tapir", "walrus", "yak", "zebra", "fox",
] as const;

/** Staff-like names, then ones that could pass for a part of Jamful, as in the handle `<username>.jamful.social`. */
export const RESERVED_USERNAMES = new Set([
  "jamful", "admin", "administrator", "support", "official", "mod", "mods",
  "moderator", "moderators", "staff", "help", "system", "root", "null",
  "undefined", "me", "you", "everyone", "here", "sysadmin", "team",
  "security", "api", "www",
  "about", "add", "app", "assets", "blog", "contact", "covers", "download", "games", "install",
  "legal", "login", "logout", "pds", "press", "privacy", "settings", "signin", "signup", "status",
  "terms", "tos",
  "avatar", "curated", "discover", "friends", "library", "profile", "saved", "signedin", "squad",
]);

const LEET: Record<string, string> = { "0": "o", "1": "i", "3": "e", "4": "a", "5": "s", "7": "t", "8": "b" };

function randomInt(maxExclusive: number): number {
  const buf = new Uint32Array(1);
  const limit = Math.floor(0x1_0000_0000 / maxExclusive) * maxExclusive;
  for (;;) {
    crypto.getRandomValues(buf);
    const value = buf[0]!;
    if (value < limit) return value % maxExclusive;
  }
}

/** `adjective-noun-NNN`; `digits` grows to 4 after repeated collisions. */
export function generateUsername(digits: 3 | 4 = 3): string {
  const adjective = USERNAME_ADJECTIVES[randomInt(USERNAME_ADJECTIVES.length)];
  const noun = USERNAME_NOUNS[randomInt(USERNAME_NOUNS.length)];
  const low = digits === 3 ? 100 : 1000;
  const number = low + randomInt(low * 9);
  return `${adjective}-${noun}-${number}`;
}

/** Lowercases and trims user input. A leading `@` is tolerated. */
export function normalizeUsernameInput(input: string): string {
  return input.trim().replace(/^@/, "").toLowerCase();
}

/**
 * Reserved names and close variants: separators and digits stripped, common
 * digit-for-letter swaps undone, and anything containing "jamful". Also `xn--`, which browsers show as
 * other letters in a handle.
 */
export function isReservedUsername(norm: string): boolean {
  if (norm.startsWith("xn--")) return true;
  const collapsed = norm.replace(/-/g, "");
  const candidates = new Set<string>([norm, collapsed]);
  const unleet = collapsed.replace(/[0-9]/g, (d) => LEET[d] ?? d);
  candidates.add(unleet);
  candidates.add(unleet.replace(/1/g, "l"));
  candidates.add(collapsed.replace(/1/g, "l").replace(/[0-9]/g, (d) => LEET[d] ?? d));
  candidates.add(collapsed.replace(/\d+$/, ""));
  candidates.add(collapsed.replace(/^\d+/, ""));
  candidates.add(unleet.replace(/s$/, ""));
  for (const candidate of candidates) {
    if (RESERVED_USERNAMES.has(candidate)) return true;
    if (candidate.includes("jamful")) return true;
  }
  return false;
}

/** Validates a custom username (already normalized). Returns the failing reason. */
export function customUsernameProblem(
  norm: string,
): Extract<UsernameUnavailableReason, "invalid" | "reserved"> | null {
  if (!USERNAME_PATTERN.test(norm)) return "invalid";
  if (isReservedUsername(norm)) return "reserved";
  return null;
}
