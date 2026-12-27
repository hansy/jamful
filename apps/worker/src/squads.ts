/**
 * Friends playing the same game. Everything is in D1 and nothing runs on a timer: whoever reads a
 * squad tidies it first (packages/shared/src/squad.ts).
 */
import {
  RANDOM_BATCH,
  SQUAD_DROP_MS,
  SQUAD_INVITE_TTL_MS,
  SQUAD_MAX,
  SQUAD_SILENT_MS,
  type SquadGame,
  type SquadState,
  type UserPreview,
} from "@jamful/shared";
import { areFriends } from "./friends";
import { approvedGameAt, randomGames } from "./games";
import { ApiError } from "./http";
import { normalizeGameUrl } from "./presence";
import { previewColumns, toPreview, type PreviewRow } from "./users";

/** Syncs come every couple of seconds with the popup open, so most need no write. */
const SEEN_WRITE_MS = 20_000;
/** How many games back a squad won't be sent again. */
const HISTORY_MAX = 50;

type SquadRow = { id: string; game_url: string | null; game_title: string | null; moves: number };
type MemberRow = PreviewRow & { ready: number; seen_at: number; away_since: number | null };
type InvitedRow = PreviewRow & { created_at: number };
type InviteRow = PreviewRow & { squad_id: string; game_url: string | null; game_title: string | null };

type Loaded = { squad: SquadRow; members: MemberRow[]; invited: InvitedRow[] };
type Read = {
  mine: Loaded | null;
  /** The newest live invite that may be shown, and who is in that squad. */
  invite: { row: InviteRow; members: MemberRow[] } | null;
};

/** `?1` is the person reading throughout. */
const MY_SQUAD = `(SELECT squad_id FROM squad_members WHERE user_id = ?1)`;

/** True unless the invited person in `i` and the inviter or a member have blocked each other. */
const UNBLOCKED = `NOT EXISTS (
  SELECT 1 FROM (
    SELECT blocked_user_id AS other FROM blocks WHERE blocker_user_id = i.user_id
    UNION ALL SELECT blocker_user_id FROM blocks WHERE blocked_user_id = i.user_id) b
  WHERE b.other = i.from_user_id
    OR b.other IN (SELECT user_id FROM squad_members WHERE squad_id = i.squad_id))`;

/** `?2` is the oldest an invite may be. */
const SHOWN_INVITE = `SELECT i.squad_id FROM squad_invites i
  WHERE i.user_id = ?1 AND i.created_at > ?2 AND ${UNBLOCKED}
  ORDER BY i.created_at DESC, i.squad_id LIMIT 1`;

function membersOf(db: D1Database, squadSql: string): D1PreparedStatement {
  return db.prepare(
    `SELECT ${previewColumns("u")}, m.ready AS ready, m.seen_at AS seen_at, m.away_since AS away_since
    FROM squad_members m JOIN users u ON u.id = m.user_id
    WHERE m.squad_id = ${squadSql}
    ORDER BY m.joined_at, m.user_id`,
  );
}

async function read(db: D1Database, userId: string, now: number): Promise<Read> {
  const live = now - SQUAD_INVITE_TTL_MS;
  const [squad, members, invited, invite, others] = await db.batch([
    db.prepare(`SELECT id, game_url, game_title, moves FROM squads WHERE id = ${MY_SQUAD}`).bind(userId),
    membersOf(db, MY_SQUAD).bind(userId),
    db.prepare(
      `SELECT ${previewColumns("u")}, i.created_at AS created_at
      FROM squad_invites i JOIN users u ON u.id = i.user_id
      WHERE i.squad_id = ${MY_SQUAD}
      ORDER BY i.created_at, i.user_id`,
    ).bind(userId),
    db.prepare(
      `SELECT ${previewColumns("u")}, s.id AS squad_id, s.game_url AS game_url, s.game_title AS game_title
      FROM squad_invites i JOIN squads s ON s.id = i.squad_id JOIN users u ON u.id = i.from_user_id
      WHERE i.user_id = ?1 AND i.squad_id = (${SHOWN_INVITE})`,
    ).bind(userId, live),
    membersOf(db, `(${SHOWN_INVITE})`).bind(userId, live),
  ]);
  const row = squad!.results[0] as SquadRow | undefined;
  const asked = invite!.results[0] as InviteRow | undefined;
  return {
    mine: row ? { squad: row, members: members!.results as MemberRow[], invited: invited!.results as InvitedRow[] } : null,
    invite: asked ? { row: asked, members: others!.results as MemberRow[] } : null,
  };
}

/** Gone too long: the game closed, or no word from their browser. */
function gone(member: MemberRow, now: number): boolean {
  const cut = now - SQUAD_DROP_MS;
  return member.seen_at < cut || (member.away_since !== null && member.away_since < cut);
}

function untidy({ members, invited }: Loaded, now: number): boolean {
  return (
    members.some((member) => gone(member, now)) ||
    invited.some((invite) => invite.created_at <= now - SQUAD_INVITE_TTL_MS) ||
    members.length + Math.min(1, invited.length) < 2 ||
    members.every((member) => member.ready === 1)
  );
}

/** Removes who and what is too old, ends a squad nobody is left to share, and moves one that is all ready. */
export async function settleSquad(db: D1Database, squadId: string, now = Date.now()): Promise<void> {
  await db.batch([
    db.prepare(`DELETE FROM squad_members WHERE squad_id = ?1 AND (seen_at < ?2 OR away_since < ?2)`)
      .bind(squadId, now - SQUAD_DROP_MS),
    db.prepare(`DELETE FROM squad_invites WHERE squad_id = ? AND created_at <= ?`)
      .bind(squadId, now - SQUAD_INVITE_TTL_MS),
    // Members and invites go with it.
    db.prepare(
      `DELETE FROM squads WHERE id = ?1
        AND (SELECT COUNT(*) FROM squad_members WHERE squad_id = ?1)
          + MIN(1, (SELECT COUNT(*) FROM squad_invites WHERE squad_id = ?1)) < 2`,
    ).bind(squadId),
  ]);
  await moveIfReady(db, squadId, now);
}

const ALL_READY = `EXISTS (SELECT 1 FROM squad_members WHERE squad_id = ?1)
  AND NOT EXISTS (SELECT 1 FROM squad_members WHERE squad_id = ?1 AND ready = 0)`;

/** An approved game that the squad hasn't just played. */
async function nextGame(db: D1Database, current: string | null, history: string[]): Promise<SquadGame | null> {
  const elsewhere = (games: SquadGame[]) => games.filter(({ url }) => url !== current);
  let pool = elsewhere(await randomGames(db, RANDOM_BATCH, history));
  if (!pool.length) pool = elsewhere(await randomGames(db, RANDOM_BATCH));
  const pick = pool[Math.floor(Math.random() * pool.length)];
  return pick ? { url: pick.url, title: pick.title } : null;
}

/** Exactly once, however many find everyone ready: the change holds only if `moves` is as it was read. */
async function moveIfReady(db: D1Database, squadId: string, now: number): Promise<void> {
  const squad = await db
    .prepare(`SELECT game_url, moves, history FROM squads WHERE id = ?1 AND ${ALL_READY}`)
    .bind(squadId)
    .first<{ game_url: string | null; moves: number; history: string }>();
  if (!squad) return;
  const history = JSON.parse(squad.history) as string[];
  const played = squad.game_url
    ? [...history.filter((url) => url !== squad.game_url), squad.game_url].slice(-HISTORY_MAX)
    : history;
  const game = await nextGame(db, squad.game_url, played);
  if (!game) return;
  await db.batch([
    db.prepare(
      `UPDATE squads SET game_url = ?2, game_title = ?3, history = ?4, moves = moves + 1
      WHERE id = ?1 AND moves = ?5 AND ${ALL_READY}`,
    ).bind(squadId, game.url, game.title, JSON.stringify(played), squad.moves),
    // Only if this batch made the move. Everyone gets a clean start on the new game.
    db.prepare(`UPDATE squad_members SET ready = 0, away_since = NULL, seen_at = ? WHERE squad_id = ? AND changes() > 0`)
      .bind(now, squadId),
  ]);
}

/** A read with everything it shows tidied first. */
async function readTidy(db: D1Database, userId: string, now: number, first?: Read): Promise<Read> {
  let seen = first ?? (await read(db, userId, now));
  // Settling can bring an older invite into view, which may need it too. Once is enough for each: with
  // no other game to go to, everyone stays ready.
  const settled = new Set<string>();
  for (let pass = 0; pass < 3; pass += 1) {
    let stale: string[] = [];
    if (seen.mine && untidy(seen.mine, now)) stale.push(seen.mine.squad.id);
    const { invite } = seen;
    if (invite && (!invite.members.length || invite.members.some((member) => gone(member, now)))) {
      stale.push(invite.row.squad_id);
    }
    stale = stale.filter((id) => !settled.has(id));
    if (!stale.length) break;
    for (const id of stale) {
      await settleSquad(db, id, now);
      settled.add(id);
    }
    seen = await read(db, userId, now);
  }
  return seen;
}

function toState({ mine, invite }: Read, now: number): SquadState {
  const preview = (row: PreviewRow): UserPreview => toPreview(row);
  const game = (row: { game_url: string | null; game_title: string | null }) =>
    row.game_url ? { url: row.game_url, title: row.game_title ?? new URL(row.game_url).hostname } : null;
  return {
    squad: mine && {
      id: mine.squad.id,
      game: game(mine.squad),
      moves: mine.squad.moves,
      members: mine.members.map((member) => ({
        user: preview(member),
        ready: member.ready === 1,
        away: member.away_since !== null || member.seen_at < now - SQUAD_SILENT_MS,
      })),
      invited: mine.invited.map(preview),
    },
    invite:
      invite && (mine?.members.length ?? 0) <= 1
        ? {
            squad_id: invite.row.squad_id,
            from: preview(invite.row),
            members: invite.members.map(preview),
            game: game(invite.row),
          }
        : null,
  };
}

export async function squadState(db: D1Database, userId: string, now = Date.now()): Promise<SquadState> {
  return toState(await readTidy(db, userId, now), now);
}

export async function syncSquad(db: D1Database, userId: string, present: boolean): Promise<SquadState> {
  const now = Date.now();
  const first = await read(db, userId, now);
  const me = first.mine?.members.find((member) => member.id === userId);
  // Someone already gone too long is out, not brought back.
  if (me && !gone(me, now)) {
    const awaySince = present ? null : (me.away_since ?? now);
    if (awaySince !== me.away_since || now - me.seen_at >= SEEN_WRITE_MS) {
      await db
        .prepare(`UPDATE squad_members SET seen_at = ?, away_since = ? WHERE user_id = ?`)
        .bind(now, awaySince, userId)
        .run();
      me.seen_at = now;
      me.away_since = awaySince;
    }
  }
  return toState(await readTidy(db, userId, now, first), now);
}

/** `on`: the page they are on. A new squad starts there if it is one of Jamful's games, and nowhere if not. */
export async function inviteToSquad(
  db: D1Database,
  userId: string,
  targetId: string,
  on: string | null,
): Promise<SquadState> {
  if (!(await areFriends(db, userId, targetId))) throw new ApiError("not_friends", "You can only invite friends.");
  const now = Date.now();
  const { mine } = await readTidy(db, userId, now);
  const game = on && !mine?.squad.game_url ? await approvedGameAt(db, on) : null;
  const newId = `sqd_${crypto.randomUUID()}`;
  const results = await db.batch([
    db.prepare(
      `INSERT INTO squads (id, created_at) SELECT ?2, ?3
      WHERE NOT EXISTS (SELECT 1 FROM squad_members WHERE user_id = ?1)`,
    ).bind(userId, newId, now),
    db.prepare(
      `INSERT INTO squad_members (user_id, squad_id, joined_at, seen_at)
      SELECT ?1, id, ?3, ?3 FROM squads WHERE id = ?2`,
    ).bind(userId, newId, now),
    db.prepare(`UPDATE squads SET game_url = ?2, game_title = ?3 WHERE id = ${MY_SQUAD} AND game_url IS NULL`)
      .bind(userId, game?.url ?? null, game?.title ?? null),
    // The count and the insert are one statement, so two invites at once can't both take the last place.
    db.prepare(
      `INSERT INTO squad_invites (squad_id, user_id, from_user_id, created_at)
      SELECT m.squad_id, ?2, ?1, ?3 FROM squad_members m
      WHERE m.user_id = ?1
        AND NOT EXISTS (SELECT 1 FROM squad_members WHERE user_id = ?2 AND squad_id = m.squad_id)
        AND (SELECT COUNT(*) FROM squad_members WHERE squad_id = m.squad_id)
          + (SELECT COUNT(*) FROM squad_invites
            WHERE squad_id = m.squad_id AND user_id <> ?2 AND created_at > ?4) < ${SQUAD_MAX}
      ON CONFLICT(squad_id, user_id) DO UPDATE SET
        from_user_id = excluded.from_user_id, created_at = excluded.created_at`,
    ).bind(userId, targetId, now, now - SQUAD_INVITE_TTL_MS),
  ]);
  const state = await squadState(db, userId, now);
  const member = state.squad?.members.some(({ user }) => user.id === targetId);
  if (!results[3]!.meta.changes && !member) throw new ApiError("squad_full", "Your squad is full.");
  return state;
}

export async function joinSquad(db: D1Database, userId: string, squadId: string): Promise<SquadState> {
  const now = Date.now();
  await settleSquad(db, squadId, now);
  const left = await squadOf(db, userId);
  const live = now - SQUAD_INVITE_TTL_MS;
  const invited = `EXISTS (SELECT 1 FROM squad_invites i
    WHERE i.squad_id = ?2 AND i.user_id = ?1 AND i.created_at > ?3 AND ${UNBLOCKED})`;
  // Someone has to be there. Of two who join each other at once, the first to leave left theirs empty.
  const room = `(SELECT COUNT(*) FROM squad_members WHERE squad_id = ?2) BETWEEN 1 AND ${SQUAD_MAX - 1}`;
  const results = await db.batch([
    db.prepare(`DELETE FROM squad_members WHERE user_id = ?1 AND squad_id <> ?2 AND ${invited} AND ${room}`)
      .bind(userId, squadId, live),
    db.prepare(
      `INSERT INTO squad_members (user_id, squad_id, joined_at, seen_at)
      SELECT ?1, ?2, ?4, ?4 WHERE ${invited} AND ${room}`,
    ).bind(userId, squadId, live, now),
    db.prepare(
      `DELETE FROM squad_invites WHERE squad_id = ?2 AND user_id = ?1
        AND EXISTS (SELECT 1 FROM squad_members WHERE user_id = ?1 AND squad_id = ?2)`,
    ).bind(userId, squadId),
  ]);
  if (!results[1]!.meta.changes) {
    const state = await squadState(db, userId, now);
    // They joined each other, or pressed twice: it worked.
    if ((state.squad?.members.length ?? 0) > 1) return state;
    const open = await db.prepare(`SELECT 1 AS x WHERE ${invited}`).bind(userId, squadId, live).first();
    if (open) throw new ApiError("squad_full", "That squad is full.");
    throw new ApiError("not_found", "That invite is gone.");
  }
  if (left) await settleSquad(db, left, now);
  return squadState(db, userId, now);
}

export async function declineSquad(db: D1Database, userId: string, squadId: string): Promise<SquadState> {
  const { meta } = await db
    .prepare(`DELETE FROM squad_invites WHERE squad_id = ? AND user_id = ?`)
    .bind(squadId, userId)
    .run();
  if (meta.changes) await settleSquad(db, squadId);
  return squadState(db, userId);
}

/** `moves` is what the player was looking at, so a press just after a move doesn't count for the next game. */
export async function setReady(db: D1Database, userId: string, ready: boolean, moves: number): Promise<SquadState> {
  const now = Date.now();
  const { mine } = await readTidy(db, userId, now);
  if (!mine) throw new ApiError("not_in_squad", "You're not in a squad.");
  await db
    .prepare(
      `UPDATE squad_members SET ready = ?1 WHERE user_id = ?2
        AND (SELECT moves FROM squads WHERE id = squad_members.squad_id) = ?3`,
    )
    .bind(ready ? 1 : 0, userId, moves)
    .run();
  return squadState(db, userId, now);
}

export async function squadOf(db: D1Database, userId: string): Promise<string | null> {
  const row = await db
    .prepare(`SELECT squad_id FROM squad_members WHERE user_id = ?`)
    .bind(userId)
    .first<{ squad_id: string }>();
  return row?.squad_id ?? null;
}

export async function leaveSquad(db: D1Database, userId: string): Promise<SquadState> {
  const squadId = await squadOf(db, userId);
  if (squadId) {
    await db.prepare(`DELETE FROM squad_members WHERE user_id = ?`).bind(userId).run();
    await settleSquad(db, squadId);
  }
  return squadState(db, userId);
}

/** Blocking someone in your squad takes you out of it. */
export async function leaveSquadOf(db: D1Database, userId: string, otherId: string): Promise<void> {
  const squadId = await squadOf(db, userId);
  if (squadId && squadId === (await squadOf(db, otherId))) await leaveSquad(db, userId);
}
