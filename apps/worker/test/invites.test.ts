import { INVITE_TTL_MS, type InviteResponse } from "@jamful/shared";
import { describe, expect, it } from "vitest";
import { api, befriend, env, newUser } from "./helpers";

describe("invites", () => {
  it("mine creates one live link and returns it again", async () => {
    const a = await newUser();
    const first = await api<InviteResponse>("GET", "/v2/invites/mine", { token: a.token });
    expect(first.status).toBe(200);
    expect(first.body.code).toMatch(/^[0-9A-Za-z]{16,128}$/);
    expect(first.body.url).toBe(`https://jamful.test/add/${first.body.code}`);
    expect(first.body.expires_at).toBeGreaterThan(Date.now() + INVITE_TTL_MS - 60_000);
    const second = await api<InviteResponse>("GET", "/v2/invites/mine", { token: a.token });
    expect(second.body.code).toBe(first.body.code);
  });

  it("preview is public and accept creates a friendship without an accept step", async () => {
    const a = await newUser();
    const b = await newUser();
    const c = await newUser();
    const { body: invite } = await api<InviteResponse>("GET", "/v2/invites/mine", { token: a.token });

    const preview = await api("GET", `/v2/invites/${invite.code}`, { headers: { Origin: "https://jamful.test" } });
    expect(preview.status).toBe(200);
    expect(preview.body).toEqual({ inviter: { username: a.me.username, avatar_url: null } });
    expect(preview.headers.get("Access-Control-Allow-Origin")).toBe("https://jamful.test"); // SITE_URL in tests

    const accepted = await api("POST", `/v2/invites/${invite.code}/accept`, { token: b.token });
    expect(accepted.status).toBe(200);
    expect(accepted.body).toEqual({
      status: "accepted",
      friend: { id: a.id, username: a.me.username, avatar_url: null, x_username: null },
    });
    // Reusable: a second person can use the same code.
    expect((await api("POST", `/v2/invites/${invite.code}/accept`, { token: c.token })).status).toBe(200);
    const friends = await api("GET", "/v2/friends", { token: a.token });
    expect(friends.body.friends.map((f: { id: string }) => f.id).sort()).toEqual([b.id, c.id].sort());

    // Already friends: idempotent success.
    const again = await api("POST", `/v2/invites/${invite.code}/accept`, { token: b.token });
    expect(again.status).toBe(200);
    expect(again.body.status).toBe("accepted");
  });

  it("works even when the inviter is invite_only and clears pending requests", async () => {
    const a = await newUser();
    const b = await newUser();
    await api("PATCH", "/v2/me/settings", { token: a.token, body: { friend_requests: "invite_only" } });
    await api("POST", "/v2/friends/requests", { token: a.token, body: { username: b.me.username } });
    const { body: invite } = await api<InviteResponse>("GET", "/v2/invites/mine", { token: a.token });
    expect((await api("POST", `/v2/invites/${invite.code}/accept`, { token: b.token })).status).toBe(200);
    const view = await api("GET", "/v2/friends", { token: b.token });
    expect(view.body.incoming).toEqual([]);
    expect(view.body.friends.map((f: { id: string }) => f.id)).toEqual([a.id]);
  });

  it("own invite returns cannot_add_self", async () => {
    const a = await newUser();
    const { body: invite } = await api<InviteResponse>("GET", "/v2/invites/mine", { token: a.token });
    const res = await api("POST", `/v2/invites/${invite.code}/accept`, { token: a.token });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("cannot_add_self");
  });

  it("blocked either way returns invite_not_found", async () => {
    const a = await newUser();
    const b = await newUser();
    const c = await newUser();
    const { body: invite } = await api<InviteResponse>("GET", "/v2/invites/mine", { token: a.token });
    await api("POST", "/v2/blocks", { token: a.token, body: { user_id: b.id } });
    const blockedByInviter = await api("POST", `/v2/invites/${invite.code}/accept`, { token: b.token });
    expect(blockedByInviter.status).toBe(404);
    expect(blockedByInviter.body.error).toBe("invite_not_found");

    await api("POST", "/v2/blocks", { token: c.token, body: { user_id: a.id } });
    const blockedInviter = await api("POST", `/v2/invites/${invite.code}/accept`, { token: c.token });
    expect(blockedInviter.body.error).toBe("invite_not_found");
  });

  it("reset invalidates the old code", async () => {
    const a = await newUser();
    const b = await newUser();
    const { body: oldInvite } = await api<InviteResponse>("GET", "/v2/invites/mine", { token: a.token });
    const reset = await api<InviteResponse>("POST", "/v2/invites/reset", { token: a.token });
    expect(reset.status).toBe(200);
    expect(reset.body.code).not.toBe(oldInvite.code);
    const old = await api("GET", `/v2/invites/${oldInvite.code}`);
    expect(old.status).toBe(404);
    expect(old.body.error).toBe("invite_not_found");
    expect((await api("POST", `/v2/invites/${oldInvite.code}/accept`, { token: b.token })).body.error).toBe("invite_not_found");
    expect((await api("GET", "/v2/invites/mine", { token: a.token })).body.code).toBe(reset.body.code);
    expect((await api("POST", `/v2/invites/${reset.body.code}/accept`, { token: b.token })).status).toBe(200);
  });

  it("expired codes are not found and mine issues a new one", async () => {
    const a = await newUser();
    const b = await newUser();
    const { body: invite } = await api<InviteResponse>("GET", "/v2/invites/mine", { token: a.token });
    await env.JAMFUL_D1.prepare("UPDATE invites SET expires_at = ? WHERE code = ?").bind(Date.now() - 1, invite.code).run();
    expect((await api("GET", `/v2/invites/${invite.code}`)).status).toBe(404);
    expect((await api("POST", `/v2/invites/${invite.code}/accept`, { token: b.token })).body.error).toBe("invite_not_found");
    const fresh = await api<InviteResponse>("GET", "/v2/invites/mine", { token: a.token });
    expect(fresh.body.code).not.toBe(invite.code);
  });

  it("unknown or malformed codes are not found", async () => {
    expect((await api("GET", "/v2/invites/doesNotExist12345678")).body.error).toBe("invite_not_found");
    expect((await api("GET", "/v2/invites/short")).body.error).toBe("invite_not_found");
  });

  it("accepting an invite from an existing friend keeps one friendship", async () => {
    const a = await newUser();
    const b = await newUser();
    await befriend(a, b);
    const { body: invite } = await api<InviteResponse>("GET", "/v2/invites/mine", { token: a.token });
    expect((await api("POST", `/v2/invites/${invite.code}/accept`, { token: b.token })).status).toBe(200);
    const rows = await env.JAMFUL_D1.prepare("SELECT COUNT(*) AS n FROM friendships WHERE user_id = ? OR friend_user_id = ?")
      .bind(a.id, a.id)
      .first<{ n: number }>();
    expect(rows?.n).toBe(2);
  });
});
