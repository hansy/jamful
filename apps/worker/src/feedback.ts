import { FEEDBACK_MAX_LENGTH } from "@jamful/shared";
import { matchRegistryGame } from "./games";
import { ApiError } from "./http";
import { normalizeGameUrl } from "./presence";

export type FeedbackInput = { gameUrl: string; registryGameId: string | null; text: string };

/**
 * Normalizes line breaks to `\n`, strips every other control character, trims,
 * and requires 1..FEEDBACK_MAX_LENGTH characters (code points). Over-long text
 * is rejected, not truncated.
 */
export function sanitizeFeedbackText(raw: unknown): string {
  if (typeof raw !== "string") throw new ApiError("invalid_request", "text is required.");
  const text = raw
    .replace(/\r\n?/g, "\n")
    .replace(/[^\S\n]*\n/g, "\n")
    .replace(/(?!\n)\p{Cc}/gu, "")
    .trim();
  const length = Array.from(text).length;
  if (length === 0) throw new ApiError("invalid_request", "text is required.");
  if (length > FEEDBACK_MAX_LENGTH) {
    throw new ApiError("invalid_request", `Feedback can be at most ${FEEDBACK_MAX_LENGTH} characters.`);
  }
  return text;
}

export function parseFeedback(body: Record<string, unknown>, allowInsecureLocal: boolean): FeedbackInput {
  if (typeof body.url !== "string" || !body.url || body.url.length > 4096) {
    throw new ApiError("invalid_request", "url is required.");
  }
  const gameUrl = normalizeGameUrl(body.url, { allowInsecureLocal });
  if (!gameUrl) throw new ApiError("invalid_request", "url must be an https:// game page.");
  const text = sanitizeFeedbackText(body.text);
  return { gameUrl, registryGameId: matchRegistryGame(gameUrl)?.id ?? null, text };
}

export async function storeFeedback(db: D1Database, userId: string, input: FeedbackInput): Promise<void> {
  await db
    .prepare(
      `INSERT INTO feedback (id, user_id, game_url, registry_game_id, text, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
    )
    .bind(crypto.randomUUID(), userId, input.gameUrl, input.registryGameId, input.text, Date.now())
    .run();
}
