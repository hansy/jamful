import { MAX_FRIEND_REQUESTS_PER_HOUR, MAX_PENDING_OUTGOING_REQUESTS } from "@jamful/shared";
import { describe, expect, it } from "vitest";
import { api, befriend, env, newUser, type TestUser } from "./helpers";

async function friendsOf(user: TestUser) {
  const res = await api("GET", "/v2/friends", { token: user.token });
  expect(res.status).toBe(200);
  return res.body as {
    friends: { id: string }[];
    incoming: { user: { id: string }; created_at: number }[];
    outgoing: { user: { id: string }; created_at: number }[];
  };
}

async function request(from: TestUser, username: string) {
  return api("POST", "/v2/friends/requests", { token: from.token, body: { username } });
}

describe("friend requests", () => {
  it("send then accept creates a mutual friendship", async () => {
    const a = await newUser();
    const b = await newUser();
    const sent = await request(a, b.me.username.toUpperCase());
    expect(sent.body).toEqual({ status: "sent" });

    expect((await friendsOf(a)).outgoing.map((r) => r.user.id)).toEqual([b.id]);
    const bView = await friendsOf(b);
    expect(bView.incoming.map((r) => r.user.id)).toEqual([a.id]);
    expect(Object.keys(bView.incoming[0]!.user).sort()).toEqual(["avatar_url", "id", "username", "x_username"]);

    const feed = await api("GET", "/v2/feed", { token: b.token });
    expect(feed.body.pending_requests).toBe(1);

    const accepted = await api("POST", `/v2/friends/requests/${a.id}/accept`, { token: b.token });
    expect(accepted.body).toEqual({ ok: true });
    expect((await friendsOf(a)).friends.map((f) => f.id)).toEqual([b.id]);
    expect((await friendsOf(b)).friends.map((f) => f.id)).toEqual([a.id]);
    expect((await friendsOf(b)).incoming).toEqual([]);
    expect((await api("GET", "/v2/feed", { token: b.token })).body.pending_requests).toBe(0);

    const again = await request(a, b.me.username);
    expect(again.status).toBe(409);
    expect(again.body.error).toBe("already_friends");

    const missing = await api("POST", `/v2/friends/requests/${a.id}/accept`, { token: b.token });
    expect(missing.status).toBe(404);
  });

  it("crossed requests auto-accept", async () => {
    const a = await newUser();
    const b = await newUser();
    expect((await request(a, b.me.username)).body).toEqual({ status: "sent" });
    expect((await request(b, a.me.username)).body).toEqual({ status: "accepted" });
    expect((await friendsOf(a)).friends.map((f) => f.id)).toEqual([b.id]);
    expect((await friendsOf(a)).outgoing).toEqual([]);
    expect((await friendsOf(b)).incoming).toEqual([]);
  });

  it("decline hides the request from the target only; cancel removes an outgoing request", async () => {
    const a = await newUser();
    const b = await newUser();
    await request(a, b.me.username);
    expect((await api("POST", `/v2/friends/requests/${a.id}/decline`, { token: b.token })).body).toEqual({ ok: true });
    expect((await friendsOf(b)).incoming).toEqual([]);
    expect((await friendsOf(a)).outgoing.map((r) => r.user.id)).toEqual([b.id]); // sender is not told
    expect((await friendsOf(a)).friends).toEqual([]);
    expect((await api("DELETE", `/v2/friends/requests/${b.id}`, { token: a.token })).body).toEqual({ ok: true });
    expect((await friendsOf(a)).outgoing).toEqual([]);

    await request(a, b.me.username);
    expect((await api("DELETE", `/v2/friends/requests/${b.id}`, { token: a.token })).body).toEqual({ ok: true });
    expect((await friendsOf(b)).incoming).toEqual([]);
  });

  it("unfriend removes both rows", async () => {
    const a = await newUser();
    const b = await newUser();
    await befriend(a, b);
    expect((await api("DELETE", `/v2/friends/${a.id}`, { token: b.token })).body).toEqual({ ok: true });
    expect((await friendsOf(a)).friends).toEqual([]);
    expect((await friendsOf(b)).friends).toEqual([]);
  });

  it("unknown names and self requests are rejected", async () => {
    const a = await newUser();
    const unknown = await request(a, "nobody_has_this_name");
    expect(unknown.status).toBe(404);
    expect(unknown.body.error).toBe("user_not_found");
    const self = await request(a, a.me.username);
    expect(self.status).toBe(400);
    expect(self.body.error).toBe("cannot_add_self");
    const bad = await api("POST", "/v2/friends/requests", { token: a.token, body: {} });
    expect(bad.body.error).toBe("invalid_request");
  });

  it("invite_only targets get a hidden request the target can't see", async () => {
    const a = await newUser();
    const b = await newUser();
    await api("PATCH", "/v2/me/settings", { token: b.token, body: { friend_requests: "invite_only" } });
    expect((await request(a, b.me.username)).body).toEqual({ status: "sent" });
    expect((await friendsOf(b)).incoming).toEqual([]);
    expect((await friendsOf(a)).outgoing.map((r) => r.user.id)).toEqual([b.id]);
    const row = await env.JAMFUL_D1.prepare("SELECT hidden FROM friend_requests WHERE from_user_id = ? AND to_user_id = ?")
      .bind(a.id, b.id)
      .first<{ hidden: number }>();
    expect(row?.hidden).toBe(1);
  });

  it("an invite_only user's own earlier request still lets the other side accept by crossing", async () => {
    const a = await newUser();
    const b = await newUser();
    await request(b, a.me.username);
    await api("PATCH", "/v2/me/settings", { token: b.token, body: { friend_requests: "invite_only" } });
    expect((await request(a, b.me.username)).body).toEqual({ status: "accepted" });
  });

  it("blocks remove friendship and requests, and hide the blocker", async () => {
    const a = await newUser();
    const b = await newUser();
    const c = await newUser();
    await befriend(a, b);
    await request(c, a.me.username);
    expect((await request(a, c.me.username)).body).toEqual({ status: "accepted" }); // crossed
    await request(b, c.me.username);

    // a blocks b: friendship gone both ways.
    expect((await api("POST", "/v2/blocks", { token: a.token, body: { user_id: b.id } })).body).toEqual({ ok: true });
    expect((await friendsOf(a)).friends.map((f) => f.id)).toEqual([c.id]);
    expect((await friendsOf(b)).friends).toEqual([]);
    const blocks = await api("GET", "/v2/blocks", { token: a.token });
    expect(blocks.body.blocked.map((u: { id: string }) => u.id)).toEqual([b.id]);

    // b's requests to a are stored hidden: b sees them pending, a sees nothing.
    expect((await request(b, a.me.username)).body).toEqual({ status: "sent" });
    expect((await friendsOf(a)).incoming).toEqual([]);
    expect((await friendsOf(b)).outgoing.map((r) => r.user.id)).toContain(a.id);

    // a can't request someone a blocked.
    expect((await request(a, b.me.username)).body.error).toBe("invalid_request");

    // Blocking a pending requester hides their request from the blocker but not from them.
    const d = await newUser();
    await request(d, b.me.username);
    await api("POST", "/v2/blocks", { token: b.token, body: { user_id: d.id } });
    expect((await friendsOf(b)).incoming.map((r) => r.user.id)).not.toContain(d.id);
    expect((await friendsOf(d)).outgoing.map((r) => r.user.id)).toEqual([b.id]);

    // Unblock never reveals the hidden request, and a resend is a no-op duplicate.
    expect((await api("DELETE", `/v2/blocks/${b.id}`, { token: a.token })).body).toEqual({ ok: true });
    expect((await api("GET", "/v2/blocks", { token: a.token })).body.blocked).toEqual([]);
    expect((await request(b, a.me.username)).body).toEqual({ status: "sent" });
    expect((await friendsOf(a)).incoming).toEqual([]);
    // Cancel then resend produces a normal, visible request.
    await api("DELETE", `/v2/friends/requests/${a.id}`, { token: b.token });
    expect((await request(b, a.me.username)).body).toEqual({ status: "sent" });
    expect((await friendsOf(a)).incoming.map((r) => r.user.id)).toEqual([b.id]);

    expect((await api("POST", "/v2/blocks", { token: a.token, body: { user_id: a.id } })).body.error).toBe("cannot_add_self");
    expect((await api("POST", "/v2/blocks", { token: a.token, body: { user_id: "usr_missing" } })).body.error).toBe("user_not_found");
  });

  it("enforces MAX_PENDING_OUTGOING_REQUESTS", async () => {
    const a = await newUser();
    const now = Date.now();
    const targets: string[] = [];
    // Seed pending requests directly to stay under the hourly rate limit.
    for (let i = 0; i < MAX_PENDING_OUTGOING_REQUESTS; i += 1) {
      const id = `usr_seed_${crypto.randomUUID()}`;
      const name = `seed-otter-${1000 + i}-${crypto.randomUUID().slice(0, 4)}`;
      targets.push(id);
      await env.JAMFUL_D1.batch([
        env.JAMFUL_D1.prepare(
          `INSERT INTO users (id, username, username_norm, username_is_generated, friend_request_policy, created_at, updated_at, last_login_at)
          VALUES (?, ?, ?, 1, 'anyone', ?, ?, ?)`,
        ).bind(id, name, name, now, now, now),
        env.JAMFUL_D1.prepare("INSERT INTO friend_requests (from_user_id, to_user_id, created_at) VALUES (?, ?, ?)")
          .bind(a.id, id, now),
      ]);
    }
    const b = await newUser();
    const res = await request(a, b.me.username);
    expect(res.status).toBe(409);
    expect(res.body.error).toBe("too_many_pending_requests");
    await api("DELETE", `/v2/friends/requests/${targets[0]}`, { token: a.token });
    expect((await request(a, b.me.username)).body).toEqual({ status: "sent" });
  });

  it("enforces MAX_FRIEND_REQUESTS_PER_HOUR", async () => {
    const a = await newUser();
    let limitedAt = -1;
    for (let i = 0; i < MAX_FRIEND_REQUESTS_PER_HOUR + 2; i += 1) {
      const res = await request(a, `nobody_${i}`);
      if (res.status === 429) {
        expect(res.body.error).toBe("rate_limited");
        limitedAt = i;
        break;
      }
      expect(res.body.error).toBe("user_not_found");
    }
    expect(limitedAt).toBe(MAX_FRIEND_REQUESTS_PER_HOUR);
  });

  it("requires auth", async () => {
    expect((await api("GET", "/v2/friends")).status).toBe(401);
    expect((await api("POST", "/v2/friends/requests", { body: { username: "x" } })).body.error).toBe("unauthorized");
  });
});
