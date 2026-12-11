import { test as base, expect } from "@playwright/test";
import { JamUser, proxyLog, proxySeq, setProxyMode, type ProxyEntry } from "./jamful";

type Users = {
  launch(name: string): Promise<JamUser>;
  all: JamUser[];
};

export const test = base.extend<{ users: Users }>({
  users: async ({}, use, testInfo) => {
    const all: JamUser[] = [];
    await use({
      all,
      async launch(name: string) {
        const u = await JamUser.launch(name);
        all.push(u);
        return u;
      },
    });
    if (testInfo.status !== testInfo.expectedStatus) {
      for (const u of all) {
        if (u.consoleErrors.length) {
          await testInfo.attach(`${u.name}-console-errors`, { body: u.consoleErrors.join("\n"), contentType: "text/plain" });
        }
      }
    }
    await setProxyMode("pass");
    await Promise.all(all.map((u) => u.close()));
  },
});

export { expect };

/** Records the proxy position; `assertNone()` fails if anything reached the API since. */
export async function apiTrafficWatch() {
  const start = await proxySeq();
  return {
    start,
    async entries(): Promise<ProxyEntry[]> {
      return proxyLog(start);
    },
    async assertNone(users: JamUser[]) {
      const entries = await proxyLog(start);
      expect(entries.map((e) => `${e.method} ${e.path}`), "API requests seen by the proxy").toEqual([]);
      for (const u of users) expect(u.apiRequests, `API requests seen by Playwright for ${u.name}`).toEqual([]);
    },
  };
}
