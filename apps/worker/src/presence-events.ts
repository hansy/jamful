import { errorMessage } from "./db";
import type {
  PresenceQueueMessage,
  PresenceSessionStartedMessage,
  PresenceSessionStoppedMessage,
} from "./types";

/** Upserts the user's current session. Skips users that no longer exist. */
export async function applySessionStarted(
  db: D1Database,
  event: PresenceSessionStartedMessage,
): Promise<void> {
  if (typeof event.url !== "string" || !event.url) {
    // Legacy v1 message (game_id only). v1 presence is retired, so drop it.
    return;
  }
  await db
    .prepare(
      `INSERT INTO presence_current (user_id, session_id, url, title, join_url, started_at, last_seen_at)
      SELECT ?, ?, ?, ?, ?, ?, ?
      WHERE EXISTS (SELECT 1 FROM users WHERE id = ?)
      ON CONFLICT(user_id) DO UPDATE SET
        session_id = excluded.session_id,
        url = excluded.url,
        title = excluded.title,
        join_url = excluded.join_url,
        started_at = excluded.started_at,
        last_seen_at = excluded.last_seen_at
      WHERE excluded.last_seen_at >= presence_current.last_seen_at`,
    )
    .bind(
      event.user_id,
      event.session_id,
      event.url,
      event.title ?? null,
      event.join_url ?? null,
      event.started_at,
      event.emitted_at,
      event.user_id,
    )
    .run();
}

export async function applySessionStopped(
  db: D1Database,
  event: PresenceSessionStoppedMessage,
): Promise<void> {
  await db
    .prepare(`DELETE FROM presence_current WHERE user_id = ? AND session_id = ?`)
    .bind(event.user_id, event.session_id)
    .run();
}

export async function handlePresenceQueueMessage(
  env: Env,
  msg: Message<PresenceQueueMessage>,
): Promise<void> {
  try {
    if (msg.body.kind === "session_started") {
      await applySessionStarted(env.JAMFUL_D1, msg.body);
    } else if (msg.body.kind === "session_stopped") {
      await applySessionStopped(env.JAMFUL_D1, msg.body);
    }
    msg.ack();
  } catch (error) {
    console.error("[jamful] presence queue error", errorMessage(error));
    msg.retry();
  }
}
