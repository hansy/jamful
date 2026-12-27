import { describe, expect, it } from "vitest";
import { api } from "./helpers";

const CHROME_ID = "inokkjgpmlfdlojccnpcopcdfoghgffa"; // 32 chars, a-p
const FIREFOX_HASH = "2c1d1a5e3c5e9b7f0d3a4b6c8e0f1a2b3c4d5e6f"; // sha1 hex, 40 chars

async function authorize(redirectUri: string) {
  return api("POST", "/auth/x/authorize-url", { body: { code_challenge: "cc", state: "st", redirect_uri: redirectUri } });
}

describe("extension redirect URI allowlist (via the authorize-url route)", () => {
  it.each([
    `https://${CHROME_ID}.chromiumapp.org/`,
    `https://${CHROME_ID}.chromiumapp.org`,
    `https://${CHROME_ID}.chromiumapp.org/cb`,
    `https://${CHROME_ID}.chromiumapp.org/oauth/x`,
    `https://${CHROME_ID.toUpperCase()}.CHROMIUMAPP.ORG/`,
    `https://${FIREFOX_HASH}.extensions.allizom.org/`,
    `https://${FIREFOX_HASH}.extensions.allizom.org`,
    `https://${FIREFOX_HASH}.extensions.allizom.org/cb`,
  ])("accepts %s", async (uri) => {
    const res = await authorize(uri);
    expect(res.status).toBe(200);
    expect(new URL(res.body.authorization_url).searchParams.get("redirect_uri")).toBe(uri);
  });

  it.each([
    // Wrong scheme or loopback
    `http://${CHROME_ID}.chromiumapp.org/`,
    `http://${FIREFOX_HASH}.extensions.allizom.org/`,
    `http://127.0.0.1/mozoauth2/${FIREFOX_HASH}`,
    `javascript://${CHROME_ID}.chromiumapp.org/`,
    // Host suffix tricks
    `https://chromiumapp.org/`,
    `https://extensions.allizom.org/`,
    `https://evil.com/.chromiumapp.org/`,
    `https://${CHROME_ID}.chromiumapp.org.evil.com/`,
    `https://${FIREFOX_HASH}.extensions.allizom.org.evil.com/`,
    `https://evil-${CHROME_ID}.chromiumapp.org/`,
    `https://a.${CHROME_ID}.chromiumapp.org/`,
    `https://a.${FIREFOX_HASH}.extensions.allizom.org/`,
    `https://${CHROME_ID}.allizom.org/`,
    `https://${FIREFOX_HASH}.chromiumapp.org/`,
    `https://${CHROME_ID}.extensions.allizom.org/`,
    `https://evilchromiumapp.org/`,
    `https://${FIREFOX_HASH}.evilextensions.allizom.org/`,
    // Malformed ids
    `https://abc.chromiumapp.org/`,
    `https://${CHROME_ID}q.chromiumapp.org/`,
    `https://zzzzzzzzzzzzzzzzzzzzzzzzzzzzzzzz.chromiumapp.org/`,
    `https://${FIREFOX_HASH.slice(0, 39)}.extensions.allizom.org/`,
    `https://${FIREFOX_HASH.slice(0, 39)}g.extensions.allizom.org/`,
    // Credentials, ports, queries, fragments, backslashes
    `https://evil.com@${CHROME_ID}.chromiumapp.org/`,
    `https://${CHROME_ID}.chromiumapp.org@evil.com/`,
    `https://user:pw@${FIREFOX_HASH}.extensions.allizom.org/`,
    `https://${CHROME_ID}.chromiumapp.org:8443/`,
    `https://${CHROME_ID}.chromiumapp.org/?next=https://evil.com`,
    `https://${FIREFOX_HASH}.extensions.allizom.org/#x`,
    `https://${CHROME_ID}.chromiumapp.org\\@evil.com/`,
    `https://evil.com\\.${CHROME_ID}.chromiumapp.org/`,
    // Junk
    "",
    "not a url",
    "/relative",
  ])("rejects %s", async (uri) => {
    const res = await authorize(uri);
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("invalid_request");
  });

  it("token route rejects a bad redirect before calling X", async () => {
    const res = await api("POST", "/auth/x/token", {
      body: { code: "c", code_verifier: "v".repeat(43), redirect_uri: "https://evil.com/cb" },
    });
    expect(res.status).toBe(400);
    expect(res.body.error).toBe("invalid_request");
  });
});
