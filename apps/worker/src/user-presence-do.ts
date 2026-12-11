import { DurableObject } from "cloudflare:workers";
import type { PresenceGame, PresenceQueueMessage, SessionBlob } from "./types";

export const SESSION_EXPIRY_MS = 120_000;
/**
 * A running session is re-announced at least this often so `presence_current.last_seen_at`
 * stays fresh. The feed ignores rows older than PRESENCE_STALE_MS, which bounds the damage
 * of a lost or reordered queue message.
 */
export const SESSION_REFRESH_MS = 5 * 60_000;
export const PRESENCE_STALE_MS = 3 * SESSION_REFRESH_MS;

/**
 * One instance per user (`idFromName(userId)`). Tracks the current presence
 * session, keyed by normalized game URL, and emits start/stop events to the
 * `presence-events` queue, which materializes `presence_current` in D1.
 * A session ends on `stop()`, on a heartbeat for a different URL, or when no
 * heartbeat arrives for SESSION_EXPIRY_MS (alarm).
 */
export class UserPresenceDO extends DurableObject<Env> {
  async heartbeat(userId: string, game: PresenceGame): Promise<{ session_id: string; is_new_session: boolean }> {
    const now = Date.now();
    const prev = await this.ctx.storage.get<Partial<SessionBlob>>("session");
    const expired = !prev || !prev.last_seen_at || now - prev.last_seen_at > SESSION_EXPIRY_MS;
    // v1 blobs have no `url`, so they always start a new session.
    const switched = !!prev && prev.url !== game.url;
    const isNew = expired || switched || !prev?.session_id || !prev.started_at;

    if (isNew && prev?.session_id && !expired) {
      // Close the previous session explicitly so presence_current never shows two games.
      await this.emit({
        kind: "session_stopped",
        user_id: userId,
        session_id: prev.session_id,
        started_at: prev.started_at ?? now,
        emitted_at: now,
      });
    }

    const detailsChanged = !isNew && (prev?.title !== game.title || prev?.join_url !== game.join_url);
    const refreshDue = !isNew && now - (prev?.last_emitted_at ?? 0) >= SESSION_REFRESH_MS;
    const shouldEmit = isNew || detailsChanged || refreshDue;

    const next: SessionBlob = {
      session_id: isNew ? crypto.randomUUID() : prev!.session_id!,
      started_at: isNew ? now : prev!.started_at!,
      last_seen_at: now,
      user_id: userId,
      url: game.url,
      title: game.title,
      join_url: game.join_url,
      last_emitted_at: shouldEmit ? now : (prev?.last_emitted_at ?? now),
    };
    await this.ctx.storage.put("session", next);
    await this.ctx.storage.setAlarm(now + SESSION_EXPIRY_MS);

    if (shouldEmit) {
      await this.emit({
        kind: "session_started",
        user_id: userId,
        session_id: next.session_id,
        url: next.url,
        title: next.title,
        join_url: next.join_url,
        started_at: next.started_at,
        emitted_at: now,
      });
    }
    return { session_id: next.session_id, is_new_session: isNew };
  }

  async stop(userId: string): Promise<void> {
    const prev = await this.ctx.storage.get<Partial<SessionBlob>>("session");
    await this.ctx.storage.delete("session");
    await this.ctx.storage.deleteAlarm();
    if (prev?.session_id) {
      await this.emit({
        kind: "session_stopped",
        user_id: userId,
        session_id: prev.session_id,
        started_at: prev.started_at ?? Date.now(),
        emitted_at: Date.now(),
      });
    }
  }

  async alarm(): Promise<void> {
    const prev = await this.ctx.storage.get<Partial<SessionBlob>>("session");
    if (!prev?.session_id || !prev.user_id) return;

    const lastSeen = prev.last_seen_at ?? 0;
    if (Date.now() - lastSeen <= SESSION_EXPIRY_MS) {
      await this.ctx.storage.setAlarm(lastSeen + SESSION_EXPIRY_MS);
      return;
    }

    await this.ctx.storage.delete("session");
    await this.emit({
      kind: "session_stopped",
      user_id: prev.user_id,
      session_id: prev.session_id,
      started_at: prev.started_at ?? Date.now(),
      emitted_at: Date.now(),
    });
  }

  private async emit(message: PresenceQueueMessage): Promise<void> {
    await this.env.PRESENCE_QUEUE.send(message);
  }
}
