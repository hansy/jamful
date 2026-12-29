import type { XUser } from "./auth-x";
import { ApiError } from "./http";
import { createUser, getUserById, getUserByXId, type UserRow } from "./users";

/** Refreshes the X handle on an X-linked user. */
async function refreshXProfile(db: D1Database, user: UserRow, xUser: XUser): Promise<UserRow> {
  const now = Date.now();
  await db
    .prepare(
      `UPDATE users
      SET x_username = ?, last_login_at = ?, updated_at = ?
      WHERE id = ?`,
    )
    .bind(xUser.username, now, now, user.id)
    .run();
  return (await getUserById(db, user.id)) ?? user;
}

/**
 * X sign-in rules:
 * 1. X already linked to user U: return U.
 * 2. Else: create a user linked to X, with the same username if it is free.
 */
export async function resolveXUser(db: D1Database, xUser: XUser): Promise<UserRow> {
  const linked = await getUserByXId(db, xUser.id);
  if (linked) return refreshXProfile(db, linked, xUser);

  try {
    return await createUser(db, { xUserId: xUser.id, xUsername: xUser.username }, xUser.username);
  } catch (error) {
    if (error instanceof ApiError && error.code === "x_account_in_use") {
      // Lost a race with a parallel sign-in for the same X account.
      const winner = await getUserByXId(db, xUser.id);
      if (winner) return winner;
    }
    throw error;
  }
}
