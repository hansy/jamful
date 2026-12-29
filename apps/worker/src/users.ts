import { packAvatar, unpackAvatar } from "@jamful/avatar";
import {
  PEOPLE_PAGE,
  USERNAME_HOLD_MS,
  USERNAME_RENAME_COOLDOWN_MS,
  usernameFrom,
  type Me,
  type UserPreview,
  type UsernameCheckResponse,
} from "@jamful/shared";
import { accountRemoved, wake } from "./atproto/changes";
import { isUniqueViolation, uniqueViolationColumn } from "./db";
import { ApiError } from "./http";
import { customUsernameProblem, generateUsername, normalizeUsernameInput } from "./usernames";

export type UserRow = {
  id: string;
  username: string;
  username_norm: string;
  username_is_generated: number;
  username_changed_at: number | null;
  x_user_id: string | null;
  x_username: string | null;
  email: string | null;
  google_user_id: string | null;
  /** Their own AT Protocol account, if they signed in with it. */
  atproto_did: string | null;
  atproto_handle: string | null;
  avatar: string | null;
  hidden: number;
  /** Kept by triggers on `follows` (migration 0008). */
  follower_count: number;
  created_at: number;
  updated_at: number;
  last_login_at: number;
};

export const USER_COLUMNS = `id, username, username_norm, username_is_generated, username_changed_at,
  x_user_id, x_username, email, google_user_id, atproto_did, atproto_handle,
  avatar, hidden, follower_count, created_at, updated_at, last_login_at`;

/** Columns needed for `UserPreview`, prefixed with a table alias. */
export function previewColumns(alias: string): string {
  return `${alias}.id AS id, ${alias}.username AS username, ${alias}.avatar AS avatar`;
}

export type PreviewRow = {
  id: string;
  username: string;
  avatar: string | null;
};

/** Only what others may see, whatever else is in the row. */
export function toPreview({ id, username, avatar }: PreviewRow): UserPreview {
  return { id, username, avatar };
}

/** From one row more than a page, ordered by username: the page, and where the next one starts. */
export function pageOfPeople(rows: PreviewRow[]): { people: UserPreview[]; next: string | null } {
  const people = rows.slice(0, PEOPLE_PAGE).map(toPreview);
  return { people, next: rows.length > PEOPLE_PAGE ? people.at(-1)!.username.toLowerCase() : null };
}

/** Hidden ends what friends see now, too. */
export async function setHidden(db: D1Database, user: UserRow, hidden: boolean): Promise<UserRow> {
  await db.batch([
    db.prepare(`UPDATE users SET hidden = ?, updated_at = ? WHERE id = ?`).bind(hidden ? 1 : 0, Date.now(), user.id),
    ...(hidden ? [db.prepare(`DELETE FROM presence_current WHERE user_id = ?`).bind(user.id)] : []),
  ]);
  return { ...user, hidden: hidden ? 1 : 0 };
}

/** As `isAnonymous`, for a row of `users`. */
export const IS_ANONYMOUS = `email IS NULL AND google_user_id IS NULL AND x_user_id IS NULL AND atproto_did IS NULL`;

/** There is no way to sign in to it: see `Me`. */
export function isAnonymous(user: UserRow): boolean {
  return !(user.email || user.google_user_id || user.x_user_id || user.atproto_did);
}

export function usernameChangeAvailableAt(user: UserRow, now = Date.now()): number | null {
  if (user.username_changed_at == null) return null;
  const at = user.username_changed_at + USERNAME_RENAME_COOLDOWN_MS;
  return at > now ? at : null;
}

export function toMe(user: UserRow, now = Date.now()): Me {
  return {
    id: user.id,
    username: user.username,
    username_is_generated: Boolean(user.username_is_generated),
    anonymous: isAnonymous(user),
    avatar: user.avatar,
    hidden: Boolean(user.hidden),
    verified: {
      email: Boolean(user.email),
      google: Boolean(user.google_user_id),
      bluesky: user.atproto_did && (user.atproto_handle ?? user.atproto_did),
      x_username: user.x_user_id ? (user.x_username ?? null) : null,
    },
    username_change_available_at: usernameChangeAvailableAt(user, now),
  };
}

export async function getUserById(db: D1Database, userId: string): Promise<UserRow | null> {
  return db.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE id = ?`).bind(userId).first<UserRow>();
}

export async function getUserByUsername(db: D1Database, username: string): Promise<UserRow | null> {
  const norm = normalizeUsernameInput(username);
  if (!norm || norm.length > 64) return null;
  return db
    .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE username_norm = ?`)
    .bind(norm)
    .first<UserRow>();
}

export async function getUserByXId(db: D1Database, xUserId: string): Promise<UserRow | null> {
  return db
    .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE x_user_id = ?`)
    .bind(xUserId)
    .first<UserRow>();
}

export async function getUserByEmail(db: D1Database, email: string): Promise<UserRow | null> {
  return db
    .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE email = ?`)
    .bind(email)
    .first<UserRow>();
}

export async function getUserByGoogleId(db: D1Database, googleUserId: string): Promise<UserRow | null> {
  return db
    .prepare(`SELECT ${USER_COLUMNS} FROM users WHERE google_user_id = ?`)
    .bind(googleUserId)
    .first<UserRow>();
}

export async function getUserByAtprotoDid(db: D1Database, did: string): Promise<UserRow | null> {
  return db.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE atproto_did = ?`).bind(did).first<UserRow>();
}

const CREATE_USER_ATTEMPTS = 12;

/** How a new account is signed in to. */
type SignIn =
  | { xUserId: string; xUsername?: string }
  | { email: string }
  | { googleUserId: string; email?: string }
  | { atprotoDid: string };

/**
 * Creates a user, called what they are called on X or Bluesky if that name is free here. Otherwise the username is
 * generated, which has the extension ask for one. A collision on that (or, astronomically unlikely, the id) is
 * retried with a fresh name; after 8 tries the number grows to 4 digits.
 * With an anonymous account, that one becomes the user instead, with all it has. Without a `signIn` it is anonymous.
 */
export async function createUser(
  db: D1Database,
  signIn: SignIn | null,
  { knownAs, anonymous }: { knownAs?: string | null; anonymous?: UserRow | null } = {},
): Promise<UserRow> {
  const options: { xUserId?: string; xUsername?: string; email?: string; googleUserId?: string; atprotoDid?: string } =
    signIn ?? {};
  const now = Date.now();
  let own = knownAs ? usernameFrom(knownAs) : null;
  if (own && (customUsernameProblem(own) || (await activeHold(db, own, now)))) own = null;
  if (anonymous) return signUp(db, anonymous, options, own);
  for (let attempt = 0; attempt < CREATE_USER_ATTEMPTS; attempt += 1) {
    const id = `usr_${crypto.randomUUID()}`;
    const username = own ?? generateUsername(attempt < 8 ? 3 : 4);
    try {
      await db
        .prepare(
          `INSERT INTO users (
            id, username, username_norm, username_is_generated, username_changed_at,
            x_user_id, x_username, email, google_user_id, atproto_did,
            created_at, updated_at, last_login_at
          ) VALUES (?, ?, ?, ?, NULL, ?, ?, ?, ?, ?, ?, ?, ?)`,
        )
        .bind(
          id,
          username,
          username,
          own ? 0 : 1,
          options.xUserId ?? null,
          options.xUserId ? (options.xUsername ?? null) : null,
          options.email ?? null,
          options.googleUserId ?? null,
          options.atprotoDid ?? null,
          now,
          now,
          now,
        )
        .run();
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const column = uniqueViolationColumn(error);
      if (column === "users.x_user_id") {
        throw new ApiError("x_account_in_use", "That X account is already linked to another Jamful account.");
      }
      if (column && column !== "users.username_norm" && column !== "users.id") throw error;
      own = null;
      continue; // username (or id) collision: retry with another name
    }
    const user = await getUserById(db, id);
    if (!user) throw new Error("user insert vanished");
    return user;
  }
  throw new ApiError("internal_error", "Couldn't pick a username. Try again.");
}

/** Gives an anonymous account its first way of signing in, and the username `own` if that is free. */
async function signUp(
  db: D1Database,
  user: UserRow,
  signIn: { xUserId?: string; xUsername?: string; email?: string; googleUserId?: string; atprotoDid?: string },
  own: string | null,
): Promise<UserRow> {
  const updated = await db
    .prepare(
      `UPDATE users SET x_user_id = ?1, x_username = ?2, email = ?3, google_user_id = ?4, atproto_did = ?5,
        username = IIF(?6, ?7, username), username_norm = IIF(?6, ?7, username_norm),
        username_is_generated = IIF(?6, 0, username_is_generated), updated_at = ?8
      WHERE id = ?9 AND ${IS_ANONYMOUS}
      RETURNING ${USER_COLUMNS}`,
    )
    .bind(
      signIn.xUserId ?? null,
      signIn.xUserId ? (signIn.xUsername ?? null) : null,
      signIn.email ?? null,
      signIn.googleUserId ?? null,
      signIn.atprotoDid ?? null,
      own ? 1 : 0,
      own ?? "",
      Date.now(),
      user.id,
    )
    .first<UserRow>()
    .catch((error: unknown) => {
      if (own && isUniqueViolation(error) && uniqueViolationColumn(error) === "users.username_norm") return "taken" as const;
      throw error;
    });
  if (updated === "taken") return signUp(db, user, signIn, null);
  // It was deleted, or signed up in another tab, a moment ago.
  if (!updated) throw new ApiError("sign_in_failed", "That sign-in didn't work. Try again.");
  return updated;
}

/** The account that owns a proven email address, made now if there is none. */
export async function findOrCreateByEmail(db: D1Database, email: string, anonymous: UserRow | null): Promise<UserRow> {
  const owner = await getUserByEmail(db, email);
  if (owner) return owner;
  try {
    return await createUser(db, { email }, { anonymous });
  } catch (error) {
    // Someone else claimed the address between the lookup and the insert.
    if (!isUniqueViolation(error)) throw error;
    const winner = await getUserByEmail(db, email);
    if (!winner) throw error;
    return winner;
  }
}

export async function touchLogin(db: D1Database, userId: string): Promise<void> {
  const now = Date.now();
  // To the hour is close enough, and saves a write each time a browser asks who it is.
  await db
    .prepare(`UPDATE users SET last_login_at = ?1, updated_at = ?1 WHERE id = ?2 AND last_login_at < ?1 - 3600000`)
    .bind(now, userId)
    .run();
}

async function activeHold(
  db: D1Database,
  norm: string,
  now: number,
): Promise<{ user_id: string } | null> {
  return db
    .prepare(`SELECT user_id FROM username_holds WHERE username_norm = ? AND expires_at > ?`)
    .bind(norm, now)
    .first<{ user_id: string }>();
}

export async function checkUsername(
  db: D1Database,
  user: UserRow,
  input: string,
): Promise<UsernameCheckResponse> {
  const norm = normalizeUsernameInput(input);
  const problem = customUsernameProblem(norm);
  if (problem) return { available: false, reason: problem };
  if (norm === user.username_norm) return { available: true };
  const now = Date.now();
  const owner = await db
    .prepare(`SELECT id FROM users WHERE username_norm = ?`)
    .bind(norm)
    .first<{ id: string }>();
  if (owner) return { available: false, reason: "taken" };
  const hold = await activeHold(db, norm, now);
  if (hold && hold.user_id !== user.id) return { available: false, reason: "held" };
  return { available: true };
}

/** Claims or changes a custom username. Returns the updated row. */
export async function changeUsername(db: D1Database, user: UserRow, input: string): Promise<UserRow> {
  const norm = normalizeUsernameInput(input);
  const problem = customUsernameProblem(norm);
  if (problem === "invalid") {
    throw new ApiError("username_invalid", "Usernames are 3 to 18 letters, digits or hyphens, with no hyphen at either end.");
  }
  if (problem === "reserved") {
    throw new ApiError("username_reserved", "That username is reserved.");
  }
  if (norm === user.username_norm) return user;

  const now = Date.now();
  const availableAt = usernameChangeAvailableAt(user, now);
  if (availableAt) {
    throw new ApiError("username_change_too_soon", "You changed your username recently. Try again later.");
  }
  const hold = await activeHold(db, norm, now);
  if (hold && hold.user_id !== user.id) {
    throw new ApiError("username_taken", "That username is taken.");
  }

  const statements: D1PreparedStatement[] = [
    db.prepare(`DELETE FROM username_holds WHERE username_norm = ? AND (user_id = ? OR expires_at <= ?)`)
      .bind(norm, user.id, now),
    db.prepare(
      `UPDATE users
      SET username = ?, username_norm = ?, username_is_generated = 0, username_changed_at = ?, updated_at = ?
      WHERE id = ?`,
    ).bind(norm, norm, now, now, user.id),
    wake(db, user.id, now),
  ];
  if (!user.username_is_generated) {
    // The old custom name is held for its owner for USERNAME_HOLD_MS.
    statements.push(
      db.prepare(
        `INSERT INTO username_holds (username_norm, user_id, expires_at) VALUES (?, ?, ?)
        ON CONFLICT(username_norm) DO UPDATE SET user_id = excluded.user_id, expires_at = excluded.expires_at`,
      ).bind(user.username_norm, user.id, now + USERNAME_HOLD_MS),
    );
  }
  try {
    await db.batch(statements);
  } catch (error) {
    if (isUniqueViolation(error)) {
      throw new ApiError("username_taken", "That username is taken.");
    }
    throw error;
  }
  const updated = await getUserById(db, user.id);
  if (!updated) throw new ApiError("unauthorized");
  return updated;
}

/** Stores what `packAvatar` would make of it, so nothing but an avatar is ever handed to other people. */
export async function setAvatar(db: D1Database, userId: string, raw: string): Promise<UserRow> {
  const avatar = unpackAvatar(raw);
  if (!avatar) throw new ApiError("invalid_request", "That isn't an avatar.");
  const user = await db
    .prepare(`UPDATE users SET avatar = ?, updated_at = ? WHERE id = ? RETURNING ${USER_COLUMNS}`)
    .bind(packAvatar(avatar), Date.now(), userId)
    .first<UserRow>();
  if (!user) throw new ApiError("unauthorized");
  return user;
}

/** Deletes the user. Every child row goes with it via ON DELETE CASCADE. */
export async function deleteUser(db: D1Database, user: UserRow): Promise<void> {
  const statements = [
    ...accountRemoved(db, user.id),
    db.prepare(`DELETE FROM users WHERE id = ?`).bind(user.id),
  ];
  if (user.email) {
    statements.push(
      db.prepare(`DELETE FROM email_codes WHERE email = ?`).bind(user.email),
      db.prepare(`DELETE FROM dev_email_outbox WHERE email = ?`).bind(user.email),
    );
  }
  await db.batch(statements);
}
