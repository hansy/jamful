/** This browser's own avatar, and sending it to the account (background only). */
import { packAvatar, starter, unpackAvatar } from "@jamful/avatar";
import { AVATAR_MAX_LENGTH } from "@jamful/shared";
import { STORAGE_KEYS } from "../storage-keys";
import { coerceStoredAvatar, type StoredAvatar } from "../state";
import { apiClient } from "./api";
import { BgError, createQueue, getStored, getToken, setStored } from "./storage";

const queue = createQueue();
const uploads = createQueue();

let changes = 0;
/** Goes up when the avatar is changed here. */
export const avatarChanges = () => changes;

const write = (avatar: StoredAvatar) => setStored({ [STORAGE_KEYS.avatar]: avatar });

/** The avatar, made up the first time. */
async function read(): Promise<StoredAvatar> {
  const stored = coerceStoredAvatar(await getStored(STORAGE_KEYS.avatar));
  if (stored) return stored;
  const made = { packed: packAvatar(starter()), dirty: false };
  await write(made);
  return made;
}

export async function ensureAvatar(): Promise<void> {
  await queue(read);
}

/**
 * Keep it here, then send it. Rejects when there is an account and it could not be sent; it is sent later then.
 * `keepOnly`: more changes are coming (the studio), so it is not sent yet.
 */
export async function setAvatar(raw: string, keepOnly = false): Promise<void> {
  const avatar = raw.length <= AVATAR_MAX_LENGTH ? unpackAvatar(raw) : null;
  if (!avatar) throw new BgError("invalid_request");
  changes += 1;
  const signedIn = (await getToken()) != null;
  await queue(() => write({ packed: packAvatar(avatar), dirty: signedIn }));
  if (signedIn && !keepOnly) await uploadAvatar();
}

/** Send the avatar if the account does not have it yet. */
export function uploadAvatar(): Promise<void> {
  return uploads(async () => {
    const { packed, dirty } = await queue(read);
    if (!dirty || !(await getToken())) return;
    await apiClient().setAvatar(packed);
    await queue(async () => {
      const now = await read();
      // Changed again meanwhile: that one has its own upload coming.
      if (now.packed === packed) await write({ packed, dirty: false });
    });
  });
}

export async function hasUnsentAvatar(): Promise<boolean> {
  return coerceStoredAvatar(await getStored(STORAGE_KEYS.avatar))?.dirty === true;
}

/**
 * The account's avatar is known. Signing in, it wins; later, not over one made
 * here that is still to be sent. An account without one gets this browser's.
 */
export async function adoptAvatar(theirs: string | null, when: "signing-in" | "refresh"): Promise<void> {
  const packed = theirs && unpackAvatar(theirs) ? theirs : null;
  await queue(async () => {
    const mine = await read();
    if (!packed) await write({ ...mine, dirty: true });
    else if ((when === "signing-in" || !mine.dirty) && (mine.dirty || mine.packed !== packed)) {
      await write({ packed, dirty: false });
    }
  });
  if (!packed) void uploadAvatar().catch(() => undefined);
}
