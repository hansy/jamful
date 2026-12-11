/**
 * Retest of finding 1/2: hidden friend requests (target blocked the sender, target is invite_only,
 * or target declined). The sender S must not be able to tell a hidden request from a normal one
 * through any response; the target T must never see it or be able to act on it.
 * API level against the real worker (flags on, relaxed rate limits).
 */
import { expect, test } from "../harness/fixtures";
import { api, newApiUser, type ApiUser } from "../harness/jamful";

/** Replace values by their types so two bodies can be compared structurally. */
function shape(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(shape);
  if (v && typeof v === "object") return Object.fromEntries(Object.entries(v).sort().map(([k, x]) => [k, shape(x)]));
  return v === null ? "null" : typeof v;
}

const send = (s: ApiUser, t: ApiUser) => api("/v2/friends/requests", { token: s.token, body: { username: t.username } });
const friendsOf = async (u: ApiUser) => (await api("/v2/friends", { token: u.token })).body;
const feedOf = async (u: ApiUser) => (await api("/v2/feed", { token: u.token })).body;
const block = (u: ApiUser, target: ApiUser) => api("/v2/blocks", { token: u.token, body: { user_id: target.id } });
const outgoingTo = async (s: ApiUser, t: ApiUser) => (await friendsOf(s)).outgoing.find((r: any) => r.user.id === t.id);

test.describe("hidden friend requests (retest of findings 1 and 2)", () => {
  test("sender cannot distinguish normal, blocked, invite_only and declined targets", async () => {
    const S = await newApiUser();
    const [Tn, Tb, Ti, Td] = [await newApiUser(), await newApiUser(), await newApiUser(), await newApiUser()];
    expect((await block(Tb, S)).status).toBe(200);
    expect((await api("/v2/me/settings", { method: "PATCH", token: Ti.token, body: { friend_requests: "invite_only" } })).status).toBe(200);

    const texts: string[] = [];
    for (const t of [Tn, Tb, Ti, Td]) {
      const r = await send(S, t);
      expect(r.status).toBe(200);
      texts.push(r.text);
      expect(r.headers.get("content-type")).toBe("application/json");
    }
    expect(new Set(texts), "byte-identical send responses").toEqual(new Set(['{"status":"sent"}']));

    // Td declines (it was a normal, visible request).
    expect((await friendsOf(Td)).incoming).toHaveLength(1);
    const dec = await api(`/v2/friends/requests/${S.id}/decline`, { method: "POST", token: Td.token });
    expect(dec.body).toEqual({ ok: true });

    const fs = await friendsOf(S);
    expect(fs.outgoing).toHaveLength(4);
    const byTarget = Object.fromEntries(fs.outgoing.map((r: any) => [r.user.id, r]));
    const ref = shape(byTarget[Tn.id]);
    for (const t of [Tb, Ti, Td]) expect(shape(byTarget[t.id]), "same keys and types as a normal entry").toEqual(ref);
    // Ordering is by send time, newest first or oldest first, but hidden ones are not grouped apart.
    const order = fs.outgoing.map((r: any) => r.user.id);
    const sentOrder = [Tn.id, Tb.id, Ti.id, Td.id];
    expect([sentOrder.join(), [...sentOrder].reverse().join()]).toContain(order.join());
    const createdBefore = Object.fromEntries(fs.outgoing.map((r: any) => [r.user.id, r.created_at]));

    // Targets: only Tn sees it; nothing in pending counts for the others.
    expect((await friendsOf(Tn)).incoming.map((r: any) => r.user.id)).toEqual([S.id]);
    expect((await feedOf(Tn)).pending_requests).toBe(1);
    for (const t of [Tb, Ti, Td]) {
      expect((await friendsOf(t)).incoming, "hidden request not in incoming").toEqual([]);
      expect((await feedOf(t)).pending_requests, "hidden request not counted").toBe(0);
    }

    // Resend: no-op with unchanged created_at, for normal and hidden alike.
    for (const t of [Tn, Tb, Ti, Td]) expect((await send(S, t)).text).toBe('{"status":"sent"}');
    const fs2 = await friendsOf(S);
    for (const r of fs2.outgoing) expect(r.created_at, "resend keeps created_at").toBe(createdBefore[r.user.id]);
    expect(fs2.outgoing).toHaveLength(4);

    // S's other views carry no hint either.
    expect(shape(await feedOf(S))).toEqual(shape({ entries: [], pending_requests: 0 }));
    expect((await api("/v2/blocks", { token: S.token })).body).toEqual({ blocked: [] });

    // T cannot act on a hidden request: accept looks exactly like a nonexistent request; decline is a silent ok.
    const ghost = await newApiUser();
    const acceptNone = await api(`/v2/friends/requests/${ghost.id}/accept`, { method: "POST", token: Tb.token });
    for (const t of [Tb, Ti, Td]) {
      const acc = await api(`/v2/friends/requests/${S.id}/accept`, { method: "POST", token: t.token });
      expect(acc.status).toBe(acceptNone.status);
      expect(acc.text).toBe(acceptNone.text);
      const d = await api(`/v2/friends/requests/${S.id}/decline`, { method: "POST", token: t.token });
      expect(d.body).toEqual({ ok: true });
    }
    expect(acceptNone.status).toBe(404);
    const fs3 = await friendsOf(S);
    expect(fs3.friends).toEqual([]);
    expect(fs3.outgoing).toHaveLength(4);
    for (const r of fs3.outgoing) expect(r.created_at).toBe(createdBefore[r.user.id]);

    // S can cancel any of them.
    for (const t of [Tn, Tb, Ti, Td]) {
      expect((await api(`/v2/friends/requests/${t.id}`, { method: "DELETE", token: S.token })).body).toEqual({ ok: true });
    }
    expect((await friendsOf(S)).outgoing).toEqual([]);
    expect((await friendsOf(Tn)).incoming).toEqual([]);
  });

  test("unblocking or leaving invite_only reveals nothing; cancel + resend makes it visible", async () => {
    const S = await newApiUser();
    const Tb = await newApiUser();
    const Ti = await newApiUser();
    await block(Tb, S);
    await api("/v2/me/settings", { method: "PATCH", token: Ti.token, body: { friend_requests: "invite_only" } });
    await send(S, Tb);
    await send(S, Ti);
    expect((await api(`/v2/blocks/${S.id}`, { method: "DELETE", token: Tb.token })).status).toBe(200);
    await api("/v2/me/settings", { method: "PATCH", token: Ti.token, body: { friend_requests: "anyone" } });
    expect((await friendsOf(Tb)).incoming).toEqual([]);
    expect((await friendsOf(Ti)).incoming).toEqual([]);
    expect((await feedOf(Tb)).pending_requests).toBe(0);
    for (const t of [Tb, Ti]) {
      await api(`/v2/friends/requests/${t.id}`, { method: "DELETE", token: S.token });
      expect((await send(S, t)).text).toBe('{"status":"sent"}');
      expect((await friendsOf(t)).incoming.map((r: any) => r.user.id)).toEqual([S.id]);
    }
  });

  test("declined request: cancel + resend is visible again; the decliner sending back makes them friends", async () => {
    const S = await newApiUser();
    const T = await newApiUser();
    await send(S, T);
    await api(`/v2/friends/requests/${S.id}/decline`, { method: "POST", token: T.token });
    await api(`/v2/friends/requests/${T.id}`, { method: "DELETE", token: S.token });
    await send(S, T);
    expect((await friendsOf(T)).incoming.map((r: any) => r.user.id)).toEqual([S.id]);
    await api(`/v2/friends/requests/${S.id}/decline`, { method: "POST", token: T.token });
    // T changes their mind and asks S: S's hidden request counts as consent.
    expect((await send(T, S)).body).toEqual({ status: "accepted" });
    expect((await friendsOf(S)).friends.map((f: any) => f.id)).toEqual([T.id]);
    expect((await friendsOf(S)).outgoing).toEqual([]);
  });

  test("invite_only target sending back to a hidden requester makes them friends; blocked target cannot", async () => {
    const S = await newApiUser();
    const Ti = await newApiUser();
    await api("/v2/me/settings", { method: "PATCH", token: Ti.token, body: { friend_requests: "invite_only" } });
    await send(S, Ti);
    expect((await send(Ti, S)).body).toEqual({ status: "accepted" });
    expect((await friendsOf(Ti)).friends.map((f: any) => f.id)).toEqual([S.id]);

    const S2 = await newApiUser();
    const Tb = await newApiUser();
    await block(Tb, S2);
    await send(S2, Tb);
    const back = await send(Tb, S2);
    expect(back.status, "a blocker must unblock before sending").toBe(400);
    expect((await friendsOf(S2)).friends).toEqual([]);
  });

  test("N1: blocking a pending requester hides their request; their whole friends body is unchanged", async () => {
    const S = await newApiUser();
    const T = await newApiUser();
    const Other = await newApiUser();
    // S has one other pending request and one friend, so the body is not trivially empty.
    await send(S, Other);
    const F = await newApiUser();
    await send(F, S);
    await api(`/v2/friends/requests/${F.id}/accept`, { method: "POST", token: S.token });
    await send(S, T);
    const before = await api("/v2/friends", { token: S.token });
    const feedBefore = await api("/v2/feed", { token: S.token });
    expect((await block(T, S)).status).toBe(200);
    const after = await api("/v2/friends", { token: S.token });
    expect(after.text, "S's GET /v2/friends is byte-identical after T blocks S").toBe(before.text);
    expect((await api("/v2/feed", { token: S.token })).text).toBe(feedBefore.text);

    // T: never sees it, cannot accept (404 not_found like a nonexistent request), decline is a no-op.
    expect((await friendsOf(T)).incoming).toEqual([]);
    expect((await feedOf(T)).pending_requests).toBe(0);
    const ghost = await newApiUser();
    const none = await api(`/v2/friends/requests/${ghost.id}/accept`, { method: "POST", token: T.token });
    const acc = await api(`/v2/friends/requests/${S.id}/accept`, { method: "POST", token: T.token });
    expect(acc.status).toBe(404);
    expect(acc.body.error).toBe("not_found");
    expect(acc.text).toBe(none.text);
    expect((await api(`/v2/friends/requests/${S.id}/decline`, { method: "POST", token: T.token })).body).toEqual({ ok: true });
    expect((await api("/v2/friends", { token: S.token })).text).toBe(before.text);
    // S: resend is a no-op.
    expect((await send(S, T)).text).toBe('{"status":"sent"}');
    expect((await api("/v2/friends", { token: S.token })).text).toBe(before.text);
    // T sending to S while blocking: 400 invalid_request.
    const tb = await send(T, S);
    expect(tb.status).toBe(400);
    expect(tb.body.error).toBe("invalid_request");
    // After unblocking, T sending to S uses S's hidden request as consent.
    await api(`/v2/blocks/${S.id}`, { method: "DELETE", token: T.token });
    expect((await friendsOf(T)).incoming, "unblocking reveals nothing").toEqual([]);
    expect((await send(T, S)).body).toEqual({ status: "accepted" });
    expect((await friendsOf(S)).friends.map((f: any) => f.id).sort()).toEqual([F.id, T.id].sort());
    expect((await friendsOf(S)).outgoing.map((r: any) => r.user.id)).toEqual([Other.id]);
  });

  test("N1: the blocker's own outgoing request is deleted; S can cancel a hidden one; deletion clears rows", async () => {
    const S2 = await newApiUser();
    const T2 = await newApiUser();
    await send(T2, S2);
    expect((await friendsOf(S2)).incoming.map((r: any) => r.user.id)).toEqual([T2.id]);
    await block(T2, S2);
    expect((await friendsOf(T2)).outgoing, "blocker's own request deleted").toEqual([]);
    expect((await friendsOf(S2)).incoming).toEqual([]);

    const S3 = await newApiUser();
    const T3 = await newApiUser();
    await send(S3, T3);
    await block(T3, S3);
    expect((await api(`/v2/friends/requests/${T3.id}`, { method: "DELETE", token: S3.token })).body).toEqual({ ok: true });
    expect((await friendsOf(S3)).outgoing).toEqual([]);
    // Re-send while blocked: hidden again, same look.
    expect((await send(S3, T3)).text).toBe('{"status":"sent"}');
    expect((await friendsOf(S3)).outgoing).toHaveLength(1);
    expect((await friendsOf(T3)).incoming).toEqual([]);
    // Deleting T3's account clears the row.
    await api("/v2/me", { method: "DELETE", token: T3.token });
    expect((await friendsOf(S3)).outgoing).toEqual([]);
  });

  test("N1: invite accept while blocked keeps the hidden row; after unblock it succeeds and clears it", async () => {
    const S = await newApiUser();
    const T = await newApiUser();
    const inv = (await api("/v2/invites/mine", { token: T.token })).body;
    await send(S, T);
    await block(T, S);
    const before = (await api("/v2/friends", { token: S.token })).text;
    const acc = await api(`/v2/invites/${inv.code}/accept`, { method: "POST", token: S.token });
    expect(acc.status).toBe(404);
    expect(acc.body.error).toBe("invite_not_found");
    expect((await api("/v2/friends", { token: S.token })).text, "hidden row kept").toBe(before);
    await api(`/v2/blocks/${S.id}`, { method: "DELETE", token: T.token });
    const ok = await api(`/v2/invites/${inv.code}/accept`, { method: "POST", token: S.token });
    expect(ok.status).toBe(200);
    expect(ok.body.status).toBe("accepted");
    const fs = await friendsOf(S);
    expect(fs.friends.map((f: any) => f.id)).toEqual([T.id]);
    expect(fs.outgoing, "hidden row cleared").toEqual([]);
  });

  test("N3 (accepted as is, documented): a blocked person can tell an invite link works for others but not for them", async () => {
    const T = await newApiUser();
    const S = await newApiUser();
    const inv = (await api("/v2/invites/mine", { token: T.token })).body;
    await block(T, S);
    const preview = await api(`/v2/invites/${inv.code}`);
    const accept = await api(`/v2/invites/${inv.code}/accept`, { method: "POST", token: S.token });
    test.info().annotations.push({
      type: "blocked invitee",
      description: `preview ${preview.status}, accept ${accept.status} ${accept.body?.error}`,
    });
    expect(preview.status).toBe(200);
    expect(accept.body.error).toBe("invite_not_found");
  });
});
