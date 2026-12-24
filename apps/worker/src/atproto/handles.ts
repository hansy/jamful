/** The server allows 3 to 18 letters, digits and hyphens before the domain. */
const MAX_NAME = 18;

/**
 * `<username>.<domain>`. Usernames may hold underscores and run to 20
 * characters, which handles can't, so some come out changed. `attempt` above 0
 * adds digits, for a name that is taken or reserved on the server.
 */
export function handleFor(username: string, domain: string, attempt: number): string {
  let name = username.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  if (attempt > 0 || name.length < 3) {
    const digits = String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0]! % 9000));
    name = `${name.slice(0, MAX_NAME - 5).replace(/-+$/, "") || "player"}-${digits}`;
  }
  return `${name.slice(0, MAX_NAME).replace(/-+$/, "")}.${domain}`;
}
