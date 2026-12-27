import { outfits, packAvatar, unpackAvatar } from "@jamful/avatar";
import { AVATAR_MAX_LENGTH, type Me } from "@jamful/shared";
import { describe, expect, it } from "vitest";
import { api, befriend, env, newUser, type TestUser } from "./helpers";

const put = (user: TestUser, avatar: unknown) => api<Me>("PUT", "/v2/me/avatar", { token: user.token, body: { avatar } });

describe("avatars", () => {
  it("stores what it was sent, re-packed, and shows it to others", async () => {
    const [user, friend] = [await newUser(), await newUser()];
    expect(user.me.avatar).toBeNull();
    const packed = packAvatar(outfits.Wizard!);
    const dirty = JSON.stringify({ ...(JSON.parse(packed) as object), junk: "<script>", finish: 999 });

    // An account without a username may too.
    const res = await put(user, dirty);
    expect(res.status).toBe(200);
    expect(res.body.avatar).not.toContain("junk");
    expect(unpackAvatar(res.body.avatar)).toEqual({ ...unpackAvatar(packed), finish: 9 });
    expect((await api("GET", "/v2/me", { token: user.token })).body.avatar).toBe(res.body.avatar);

    await befriend(user, friend);
    expect((await api("GET", "/v2/friends", { token: friend.token })).body.friends[0].avatar).toBe(res.body.avatar);
  });

  it("rejects what is not an avatar", async () => {
    const user = await newUser();
    for (const bad of ["", "nope", "[1]", "3", "null", 5, undefined, `{"a":"${"x".repeat(AVATAR_MAX_LENGTH)}"}`]) {
      expect((await put(user, bad)).body.error, String(bad).slice(0, 20)).toBe("invalid_request");
    }
    expect((await api("PUT", "/v2/me/avatar", { body: { avatar: "{}" } })).status).toBe(401);
  });
});
