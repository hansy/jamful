import { ApiError } from "../http";
import { createUser, getUserByAtprotoDid, getUserById, isAnonymous, type UserRow } from "../users";
import { accountCreated, accountRemoved, wake } from "./changes";
import type { OwnAccount } from "./client";

/** People who sign in with an AT Protocol account of their own. It then holds their records, not one of Jamful's. */

const IN_USE = "That Bluesky account is already used by another Jamful account.";

type OwnRow = { did: string | null; session_enc: string | null; space: string | null };

/**
 * 1. The account is already connected to a user: that user. Refused when signed in as another.
 * 2. Else, signed in: connect it to the caller.
 * 3. Else: a new user, which an anonymous caller becomes.
 * `seal` encrypts the session for the user it ends up with.
 */
export async function resolveOwnAccount(
  db: D1Database,
  account: OwnAccount,
  caller: UserRow | null,
  seal: (userId: string, session: string) => Promise<string>,
): Promise<UserRow> {
  const { did, handle } = account;
  const anonymous = caller && isAnonymous(caller) ? caller : null;
  const signedInAs = anonymous ? null : caller;
  const owner = await getUserByAtprotoDid(db, did);
  if (owner && signedInAs && owner.id !== signedInAs.id) throw new ApiError("bluesky_account_in_use", IN_USE);
  let user = owner ?? signedInAs;
  if (user?.atproto_did && user.atproto_did !== did) {
    throw new ApiError("bluesky_account_in_use", "Your Jamful account is connected to another Bluesky account.");
  }
  const taken = await db
    .prepare(`SELECT user_id FROM atproto_accounts WHERE did = ? AND user_id IS NOT ?`)
    .bind(did, user?.id ?? null)
    .first();
  if (taken) throw new ApiError("bluesky_account_in_use", IN_USE);
  if (!user) {
    try {
      user = await createUser(db, { atprotoDid: did }, { knownAs: handle, anonymous });
    } catch (error) {
      // Lost a race with the same person signing in twice at once.
      user = await getUserByAtprotoDid(db, did);
      if (!user) throw error;
    }
  }

  const now = Date.now();
  const session = await seal(user.id, account.session);
  const current = await db
    .prepare(`SELECT did, session_enc, space FROM atproto_accounts WHERE user_id = ?`)
    .bind(user.id)
    .first<OwnRow>();
  const name = db
    .prepare(`UPDATE users SET atproto_did = ?, atproto_handle = ?, updated_at = ? WHERE id = ?`)
    .bind(did, handle, now, user.id);
  if (current?.did === did) {
    await db.batch([
      name,
      db
        .prepare(`UPDATE atproto_accounts SET session_enc = ?, failures = 0, next_sync_at = ? WHERE user_id = ?`)
        .bind(session, now, user.id),
      // Marks may have been dropped while Jamful was shut out, or had no private storage to use.
      ...(current.session_enc && current.space ? [] : accountCreated(db, user.id)),
    ]);
  } else {
    await db.batch([
      ...accountRemoved(db, user.id),
      name,
      db.prepare(`DELETE FROM atproto_accounts WHERE user_id = ?`).bind(user.id),
      // They may have disconnected it a moment ago. Its records are wanted again.
      db.prepare(`DELETE FROM atproto_deletions WHERE did = ?`).bind(did),
      db
        .prepare(`INSERT INTO atproto_accounts (user_id, did, session_enc, next_sync_at) VALUES (?, ?, ?, ?)`)
        .bind(user.id, did, session, now),
      ...accountCreated(db, user.id),
    ]);
  }
  return (await getUserById(db, user.id)) ?? user;
}

/** Goes back to an account that Jamful runs. */
export async function disconnectOwnAccount(db: D1Database, user: UserRow): Promise<UserRow> {
  if (!user.atproto_did) return user;
  if (!user.email && !user.google_user_id && !user.x_user_id) {
    throw new ApiError("only_sign_in", "Add another way to sign in first.");
  }
  await db.batch([
    ...accountRemoved(db, user.id),
    db
      .prepare(`UPDATE users SET atproto_did = NULL, atproto_handle = NULL, updated_at = ? WHERE id = ?`)
      .bind(Date.now(), user.id),
    db.prepare(`DELETE FROM atproto_accounts WHERE user_id = ?`).bind(user.id),
    wake(db, user.id),
  ]);
  return (await getUserById(db, user.id)) ?? user;
}
