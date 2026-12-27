import {
  FRIEND_CODE_ALPHABET,
  FRIEND_CODE_LENGTH,
  readFriendCode,
  type AddFriendResponse,
  type FriendCodeOwnerResponse,
  type FriendCodeResponse,
} from "@jamful/shared";
import { isUniqueViolation } from "./db";
import { areFriends, blockedEitherWay, makeFriends } from "./friends";
import { ApiError } from "./http";
import { USER_COLUMNS, userPreview, type UserRow } from "./users";

/** Random without a bias towards the first letters. */
function generateFriendCode(): string {
  const letters = FRIEND_CODE_ALPHABET.length;
  let code = "";
  while (code.length < FRIEND_CODE_LENGTH) {
    const [byte] = crypto.getRandomValues(new Uint8Array(1));
    if (byte! < 256 - (256 % letters)) code += FRIEND_CODE_ALPHABET[byte! % letters];
  }
  return code;
}

async function codeOf(db: D1Database, userId: string): Promise<string | null> {
  const row = await db.prepare(`SELECT friend_code FROM users WHERE id = ?`).bind(userId).first<{ friend_code: string | null }>();
  return row?.friend_code ?? null;
}

/** Someone's own code, made now if they have none. It never changes. */
export async function getFriendCode(db: D1Database, userId: string): Promise<FriendCodeResponse> {
  for (let attempt = 0; attempt < 5; attempt += 1) {
    const code = await codeOf(db, userId);
    if (code) return { code };
    try {
      await db
        .prepare(`UPDATE users SET friend_code = ? WHERE id = ? AND friend_code IS NULL`)
        .bind(generateFriendCode(), userId)
        .run();
    } catch (error) {
      // Someone else has that one: try another.
      if (!isUniqueViolation(error)) throw error;
    }
  }
  throw new ApiError("internal_error");
}

async function ownerOf(db: D1Database, typed: string): Promise<UserRow> {
  const code = readFriendCode(typed);
  const owner = code
    ? await db.prepare(`SELECT ${USER_COLUMNS} FROM users WHERE friend_code = ?`).bind(code).first<UserRow>()
    : null;
  if (!owner) throw new ApiError("friend_code_not_found", "That code doesn't work.");
  return owner;
}

export async function friendCodeOwner(db: D1Database, code: string): Promise<FriendCodeOwnerResponse> {
  return { owner: userPreview(await ownerOf(db, code)) };
}

/** Makes both friends at once. Giving someone your code is saying yes. */
export async function addFriendByCode(db: D1Database, user: UserRow, code: string): Promise<AddFriendResponse> {
  const owner = await ownerOf(db, code);
  if (owner.id === user.id) throw new ApiError("cannot_add_self", "That's your own code.");
  if (await blockedEitherWay(db, user.id, owner.id)) {
    throw new ApiError("friend_code_not_found", "That code doesn't work.");
  }
  const added = !(await areFriends(db, user.id, owner.id));
  if (added) await makeFriends(db, user.id, owner.id);
  return { friend: userPreview(owner), added };
}
