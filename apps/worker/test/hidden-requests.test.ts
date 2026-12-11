import { MAX_PENDING_OUTGOING_REQUESTS } from "@jamful/shared";
import { describe, expect, it } from "vitest";
import { api, env, newUser, type TestUser } from "./helpers";

type Outgoing = { user: Record<string, unknown>; created_at: number };

async function friends(user: TestUser) {
  const res = await api("GET", "/v2/friends", { token: user.token });
  expect(res.status).toBe(200);
  return res.body as { friends: { id: string }[]; incoming: Outgoing[]; outgoing: Outgoing[] };
}

async function send(from: TestUser, to: TestUser) {
  return api("POST", "/v2/friends/requests", { token: from.token, body: { username: to.me.username } });
}

async function pending(user: TestUser): Promise<number> {
  return (await api("GET", "/v2/feed", { token: user.token })).body.pending_requests;
}

async function hiddenFlag(from: TestUser, to: TestUser): Promise<number | null> {
  const row = await env.JAMFUL_D1.prepare("SELECT hidden FROM friend_requests WHERE from_user_id = ? AND to_user_id = ?")
    .bind(from.id, to.id)
    .first<{ hidden: number }>();
  return row ? row.hidden : null;
}

/** The sender-visible outgoing entry for `to`, or undefined. */
async function outgoingTo(from: TestUser, to: TestUser): Promise<Outgoing | undefined> {
  return (await friends(from)).outgoing.find((r) => r.user.id === to.id);
}

/** Sets up a sender S with one normal and three hidden requests (blocked, invite_only, declined). */
async function scenario() {
  const sender = await newUser();
  const normal = await newUser();
  const blocker = await newUser();
  const inviteOnly = await newUser();
  const decliner = await newUser();
  await api("POST", "/v2/blocks", { token: blocker.token, body: { user_id: sender.id } });
  await api("PATCH", "/v2/me/settings", { token: inviteOnly.token, body: { friend_requests: "invite_only" } });

  const sendResponses = {
    normal: await send(sender, normal),
    blocker: await send(sender, blocker),
    inviteOnly: await send(sender, inviteOnly),
    decliner: await send(sender, decliner),
  };
  const decline = await api("POST", `/v2/friends/requests/${sender.id}/decline`, { token: decliner.token });
  expect(decline.body).toEqual({ ok: true });
  return { sender, normal, blocker, inviteOnly, decliner, sendResponses };
}

describe("hidden friend requests", () => {
  it("are indistinguishable from normal pending requests for the sender", async () => {
    const { sender, normal, blocker, inviteOnly, decliner, sendResponses } = await scenario();

    // Send responses: same status code and identical bodies.
    for (const res of Object.values(sendResponses)) {
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ status: "sent" });
    }
    expect(await hiddenFlag(sender, normal)).toBe(0);
    expect(await hiddenFlag(sender, blocker)).toBe(1);
    expect(await hiddenFlag(sender, inviteOnly)).toBe(1);
    expect(await hiddenFlag(sender, decliner)).toBe(1);

    // Outgoing entries: same keys, same field types, user is the target's public preview.
    const view = await friends(sender);
    expect(view.outgoing).toHaveLength(4);
    const reference = view.outgoing.find((r) => r.user.id === normal.id)!;
    for (const target of [normal, blocker, inviteOnly, decliner]) {
      const entry = view.outgoing.find((r) => r.user.id === target.id)!;
      expect(Object.keys(entry).sort()).toEqual(Object.keys(reference).sort());
      expect(Object.keys(entry.user).sort()).toEqual(Object.keys(reference.user).sort());
      expect(entry.user).toEqual({ id: target.id, username: target.me.username, avatar_url: null, x_username: null });
      expect(typeof entry.created_at).toBe("number");
    }
    expect(Object.keys(reference).sort()).toEqual(["created_at", "user"]);

    // Repeat sends: identical no-op responses, no new rows, created_at unchanged.
    for (const target of [normal, blocker, inviteOnly, decliner]) {
      const before = await outgoingTo(sender, target);
      const again = await send(sender, target);
      expect(again.status).toBe(200);
      expect(again.body).toEqual({ status: "sent" });
      expect(await outgoingTo(sender, target)).toEqual(before);
    }

    // Sender's own counters are unaffected either way.
    expect(await pending(sender)).toBe(0);
    expect(view.incoming).toEqual([]);

    // Cancel: identical responses, entry disappears.
    for (const target of [normal, blocker, inviteOnly, decliner]) {
      const res = await api("DELETE", `/v2/friends/requests/${target.id}`, { token: sender.token });
      expect(res.status).toBe(200);
      expect(res.body).toEqual({ ok: true });
      expect(await outgoingTo(sender, target)).toBeUndefined();
    }
  });

  it("are invisible to the target and can't be accepted or declined by them", async () => {
    const { sender, blocker, inviteOnly, decliner } = await scenario();
    const stranger = await newUser();
    const notFound = await api("POST", `/v2/friends/requests/${stranger.id}/accept`, { token: blocker.token });
    expect(notFound.status).toBe(404);

    for (const target of [blocker, inviteOnly, decliner]) {
      const view = await friends(target);
      expect(view.incoming).toEqual([]);
      expect(await pending(target)).toBe(0);
      const accept = await api("POST", `/v2/friends/requests/${sender.id}/accept`, { token: target.token });
      expect(accept.status).toBe(notFound.status);
      expect(accept.body).toEqual(notFound.body);
      const decline = await api("POST", `/v2/friends/requests/${sender.id}/decline`, { token: target.token });
      expect(decline.body).toEqual({ ok: true });
      expect(await hiddenFlag(sender, target)).toBe(1);
      expect((await friends(target)).friends).toEqual([]);
    }
  });

  it("are never revealed or accepted by an unblock or policy change", async () => {
    const { sender, blocker, inviteOnly } = await scenario();
    await api("DELETE", `/v2/blocks/${sender.id}`, { token: blocker.token });
    await api("PATCH", "/v2/me/settings", { token: inviteOnly.token, body: { friend_requests: "anyone" } });
    for (const target of [blocker, inviteOnly]) {
      expect((await friends(target)).incoming).toEqual([]);
      expect(await pending(target)).toBe(0);
      expect((await friends(target)).friends).toEqual([]);
      expect((await api("POST", `/v2/friends/requests/${sender.id}/accept`, { token: target.token })).status).toBe(404);
      // The sender still sees it pending; resending is a no-op.
      expect(await outgoingTo(sender, target)).toBeDefined();
      expect((await send(sender, target)).body).toEqual({ status: "sent" });
      expect((await friends(target)).incoming).toEqual([]);
    }
  });

  it("crossed: the target sending a request back is consent and makes them friends", async () => {
    const { sender, inviteOnly, decliner, blocker } = await scenario();
    for (const target of [inviteOnly, decliner]) {
      const res = await send(target, sender);
      expect(res.body).toEqual({ status: "accepted" });
      expect((await friends(sender)).friends.map((f) => f.id)).toContain(target.id);
      expect((await friends(target)).friends.map((f) => f.id)).toEqual([sender.id]);
      expect(await hiddenFlag(sender, target)).toBeNull();
      expect(await outgoingTo(sender, target)).toBeUndefined();
    }

    // While the target's block is in place, the target can't send (they must unblock first).
    const blocked = await send(blocker, sender);
    expect(blocked.status).toBe(400);
    expect(blocked.body.error).toBe("invalid_request");
    expect(await hiddenFlag(sender, blocker)).toBe(1);
    // After unblocking, sending back is consent.
    await api("DELETE", `/v2/blocks/${sender.id}`, { token: blocker.token });
    expect((await send(blocker, sender)).body).toEqual({ status: "accepted" });
    expect((await friends(blocker)).friends.map((f) => f.id)).toEqual([sender.id]);
  });

  it("cancel then resend after a decline is allowed and visible again", async () => {
    const a = await newUser();
    const b = await newUser();
    await send(a, b);
    await api("POST", `/v2/friends/requests/${a.id}/decline`, { token: b.token });
    expect((await friends(b)).incoming).toEqual([]);
    await api("DELETE", `/v2/friends/requests/${b.id}`, { token: a.token });
    expect((await send(a, b)).body).toEqual({ status: "sent" });
    expect(await hiddenFlag(a, b)).toBe(0);
    expect((await friends(b)).incoming.map((r) => r.user.id)).toEqual([a.id]);
  });

  it("blocking a pending requester hides their request without changing their view", async () => {
    const s = await newUser();
    const other = await newUser();
    const t = await newUser();
    await send(s, other);
    await send(s, t);
    await send(s, await newUser());
    const before = await friends(s);
    expect((await friends(t)).incoming.map((r) => r.user.id)).toEqual([s.id]);

    expect((await api("POST", "/v2/blocks", { token: t.token, body: { user_id: s.id } })).body).toEqual({ ok: true });

    // S's outgoing list is byte-identical: same entries, same created_at, same order.
    expect(await friends(s)).toEqual(before);
    expect(await hiddenFlag(s, t)).toBe(1);
    // T sees nothing and can't act on it.
    expect((await friends(t)).incoming).toEqual([]);
    expect(await pending(t)).toBe(0);
    expect((await api("POST", `/v2/friends/requests/${s.id}/accept`, { token: t.token })).status).toBe(404);
    // S: resend is a no-op, cancel works.
    expect((await send(s, t)).body).toEqual({ status: "sent" });
    expect(await friends(s)).toEqual(before);
    // T must unblock before sending to S.
    expect((await send(t, s)).body.error).toBe("invalid_request");
    // Unblocking reveals nothing.
    await api("DELETE", `/v2/blocks/${s.id}`, { token: t.token });
    expect((await friends(t)).incoming).toEqual([]);
    expect(await hiddenFlag(s, t)).toBe(1);
    // After unblocking, T sending to S is consent: friends.
    expect((await send(t, s)).body).toEqual({ status: "accepted" });
    expect((await friends(s)).friends.map((f) => f.id)).toEqual([t.id]);
    expect(await hiddenFlag(s, t)).toBeNull();
  });

  it("blocking still lets the blocked sender cancel", async () => {
    const s = await newUser();
    const t = await newUser();
    await send(s, t);
    await api("POST", "/v2/blocks", { token: t.token, body: { user_id: s.id } });
    expect((await api("DELETE", `/v2/friends/requests/${t.id}`, { token: s.token })).body).toEqual({ ok: true });
    expect((await friends(s)).outgoing).toEqual([]);
    expect(await hiddenFlag(s, t)).toBeNull();
  });

  it("blocking deletes the blocker's own outgoing request and the friendship", async () => {
    // Blocker's own request (even a hidden one) is deleted.
    const c = await newUser();
    const d = await newUser();
    await api("PATCH", "/v2/me/settings", { token: d.token, body: { friend_requests: "invite_only" } });
    await send(c, d);
    await api("POST", "/v2/blocks", { token: c.token, body: { user_id: d.id } });
    expect(await hiddenFlag(c, d)).toBeNull();
    expect((await friends(c)).outgoing).toEqual([]);

    // A declined request from the blocked person stays hidden.
    const a = await newUser();
    const b = await newUser();
    await send(a, b);
    await api("POST", `/v2/friends/requests/${a.id}/decline`, { token: b.token });
    await api("POST", "/v2/blocks", { token: b.token, body: { user_id: a.id } });
    expect(await hiddenFlag(a, b)).toBe(1);
    expect((await friends(a)).outgoing.map((r) => r.user.id)).toEqual([b.id]);
  });

  it("account deletion removes hidden requests on both sides", async () => {
    const s = await newUser();
    const t = await newUser();
    await send(s, t);
    await api("POST", "/v2/blocks", { token: t.token, body: { user_id: s.id } });
    await api("DELETE", "/v2/me", { token: t.token });
    expect(await hiddenFlag(s, t)).toBeNull();
    expect((await friends(s)).outgoing).toEqual([]);

    const u = await newUser();
    const v = await newUser();
    await send(u, v);
    await api("POST", `/v2/friends/requests/${u.id}/decline`, { token: v.token });
    await api("DELETE", "/v2/me", { token: u.token });
    const rows = await env.JAMFUL_D1.prepare("SELECT COUNT(*) AS n FROM friend_requests WHERE to_user_id = ?")
      .bind(v.id)
      .first<{ n: number }>();
    expect(rows?.n).toBe(0);
  });

  it("an invite from the blocker is refused while blocked and clears hidden rows after unblock", async () => {
    const s = await newUser();
    const t = await newUser();
    await send(s, t);
    await api("POST", "/v2/blocks", { token: t.token, body: { user_id: s.id } });
    const { body: invite } = await api("GET", "/v2/invites/mine", { token: t.token });
    expect((await api("POST", `/v2/invites/${invite.code}/accept`, { token: s.token })).body.error).toBe("invite_not_found");
    expect(await hiddenFlag(s, t)).toBe(1);
    await api("DELETE", `/v2/blocks/${s.id}`, { token: t.token });
    expect((await api("POST", `/v2/invites/${invite.code}/accept`, { token: s.token })).status).toBe(200);
    expect(await hiddenFlag(s, t)).toBeNull();
    expect((await friends(s)).outgoing).toEqual([]);
  });

  it("an invite clears hidden requests and makes them friends", async () => {
    const a = await newUser();
    const b = await newUser();
    await api("PATCH", "/v2/me/settings", { token: b.token, body: { friend_requests: "invite_only" } });
    await send(a, b);
    const { body: invite } = await api("GET", "/v2/invites/mine", { token: b.token });
    expect((await api("POST", `/v2/invites/${invite.code}/accept`, { token: a.token })).status).toBe(200);
    expect(await hiddenFlag(a, b)).toBeNull();
    expect((await friends(a)).outgoing).toEqual([]);
  });

  it("count toward the sender's pending cap", async () => {
    const sender = await newUser();
    const now = Date.now();
    for (let i = 0; i < MAX_PENDING_OUTGOING_REQUESTS; i += 1) {
      const id = `usr_cap_${crypto.randomUUID()}`;
      const name = `cap-otter-${crypto.randomUUID().slice(0, 8)}`;
      await env.JAMFUL_D1.batch([
        env.JAMFUL_D1.prepare(
          `INSERT INTO users (id, username, username_norm, username_is_generated, friend_request_policy, created_at, updated_at, last_login_at)
          VALUES (?, ?, ?, 1, 'invite_only', ?, ?, ?)`,
        ).bind(id, name, name, now, now, now),
        // All hidden.
        env.JAMFUL_D1.prepare("INSERT INTO friend_requests (from_user_id, to_user_id, created_at, hidden) VALUES (?, ?, ?, 1)")
          .bind(sender.id, id, now),
      ]);
    }
    const target = await newUser();
    const res = await send(sender, target);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("too_many_pending_requests");
    expect((await friends(sender)).outgoing).toHaveLength(MAX_PENDING_OUTGOING_REQUESTS);
  });
});
