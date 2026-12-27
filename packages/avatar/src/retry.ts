/** The pauses before asking again for code that did not load. */
const RETRY_MS = [1000, 4000];

/** `load`, asked again if it fails. Rejects when the last try does. */
export async function retrying<T>(load: () => Promise<T>): Promise<T> {
  for (const pause of RETRY_MS) {
    try {
      return await load();
    } catch {
      await new Promise((done) => setTimeout(done, pause));
    }
  }
  return load();
}
