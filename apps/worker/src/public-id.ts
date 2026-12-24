/** A stable name for a visit that is safe to show others: the `sid` itself can end it. */
export async function publicId(purpose: "visitor" | "feed", sid: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${purpose}:${sid}`));
  const hex = [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
  return hex.slice(0, 16);
}
