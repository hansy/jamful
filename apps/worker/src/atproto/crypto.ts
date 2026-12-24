import { fromBase64url, toBase64url } from "../bytes";

/** AES-256-GCM for the credentials Jamful holds. Bound to one user, so rows can't be swapped. */

async function importKey(hex: string): Promise<CryptoKey> {
  if (!/^[0-9a-f]{64}$/i.test(hex)) throw new Error("ATPROTO_ACCOUNT_KEY must be 64 hex characters");
  const bytes = Uint8Array.from(hex.match(/../g)!, (pair) => parseInt(pair, 16));
  return crypto.subtle.importKey("raw", bytes, "AES-GCM", false, ["encrypt", "decrypt"]);
}

export async function seal(accountKey: string, userId: string, plain: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const sealed = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: new TextEncoder().encode(userId) },
    await importKey(accountKey),
    new TextEncoder().encode(plain),
  );
  return `${toBase64url(iv)}.${toBase64url(new Uint8Array(sealed))}`;
}

export async function open(accountKey: string, userId: string, sealed: string): Promise<string> {
  const [iv, data] = sealed.split(".");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64url(iv!), additionalData: new TextEncoder().encode(userId) },
    await importKey(accountKey),
    fromBase64url(data!),
  );
  return new TextDecoder().decode(plain);
}
