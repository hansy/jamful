/** Stands in for the browser and Jamful's background: same messages, made-up people and games. */
import { outfits, packAvatar, starter, unpackAvatar } from "@jamful/avatar";
import { fileOf } from "./covers";
import { dismissToast } from "~extension/components/ui";
import { LIST, type GameId, type Step } from "./games";
import type { BackgroundMessage } from "~extension/lib/messages";

type Listener = (...args: any[]) => void;
const event = () => { const all = new Set<Listener>(); return { addListener: (l: Listener) => void all.add(l), removeListener: (l: Listener) => void all.delete(l), emit: (...a: any[]) => all.forEach((l) => l(...a)) }; };
const onChanged = event(), onUpdated = event();
const local: Record<string, any> = {}, session: Record<string, any> = {};
const set = (v: Record<string, unknown>) => { const c: any = {}; for (const k in v) { c[k] = { oldValue: local[k], newValue: v[k] }; local[k] = v[k]; } onChanged.emit(c, "local"); };
const pick = (from: any, keys: any) => { const out: any = {}; for (const k of keys == null ? Object.keys(from) : [keys].flat()) if (k in from) out[k] = from[k]; return structuredClone(out); };

export const GAMES = Object.fromEntries(LIST.map(([id, title, path, genre]) => [id, { url: `https://opengame.io/${path}`, title, cover: fileOf(id), genres: [genre] }])) as Record<GameId, { url: string; title: string; cover: string; genres: string[] }>;
const IDS = LIST.map(([id]) => id) as GameId[];
export const after = (id: GameId) => IDS[(IDS.indexOf(id) + 1) % IDS.length]!;

// ---- The page the pretend tab is on, for the homepage around the popup ----
export type View = { page: "game" | "avatar" | "games" | "profile"; game: GameId; visit: number };
let view: View = { page: "game", game: "waffle-peak", visit: 0 };
const views = event();
export const demo = {
  subscribe: (l: Listener) => (views.addListener(l), () => views.removeListener(l)),
  view: () => view,
  go(next: Partial<View>) { view = { ...view, ...next, visit: view.visit + 1 }; views.emit(); onUpdated.emit(1, { status: "complete" }); },
  profile() { demo.go({ page: "profile" }); },
};

const KEY = "jamful:avatar";
// A browser may refuse to keep anything.
export const kept = (key: string) => { try { return localStorage.getItem(key); } catch { return null; } };
export const keep = (key: string, value: string) => { try { localStorage.setItem(key, value); } catch { /* Only for this visit, then. */ } };
const mine = () => { const p = kept(KEY); return p && unpackAvatar(p) ? p : null; };
const own = mine() ?? packAvatar(starter());
keep(KEY, own);
const dress = (id: string, look: string) => ({ id, username: id, avatar: packAvatar({ ...outfits[look]!, seed: id.length * 77 }) });
export const people = { gus: dress("gus", "Knight"), priya: dress("priya", "Skater"), sam: dress("sam", "Ranger"), dottie: dress("dottie", "Barista") };
const friends = Object.values(people);
const like = (id: GameId, days: number, curated: boolean) => ({ id: id as string, url: GAMES[id].url, origin: "https://opengame.io", title: GAMES[id].title, iconUrl: null, coverId: null, cover: GAMES[id].cover, genres: GAMES[id].genres, likedAt: Date.now() - days * 864e5, lastPlayedAt: null, playCount: 1, totalPlayMs: 6e5, pinned: false, tags: [], curatedAt: curated ? Date.now() - days * 864e5 : null, inAccount: true });
const saved = [like("clouds-of-oraya", 1, true), like("powder-keg-2", 2, false), like("snapshift-rc", 3, true), like("sunwise-geis", 5, false), like("tenfold", 7, true), like("hadal", 9, false)];
const you = () => ({ id: "you", username: "you", avatar: local.avatar.packed as string });
const playing = (who: keyof typeof people, id: GameId) => ({ friend: people[who], game: { url: GAMES[id].url, name: GAMES[id].title, cover: GAMES[id].cover }, join_url: null, session_id: who, started_at: Date.now() - 6e5 });
Object.assign(local, {
  accessToken: "demo", avatar: { packed: own, dirty: false },
  account: { me: { id: "you", username: "you", username_is_generated: false, anonymous: false, avatar: own, hidden: false, verified: { email: true, google: false, bluesky: null, x_username: null }, username_change_available_at: null }, sessionExpired: false, meFetchedAt: Date.now() },
  likes: { version: 1, items: Object.fromEntries(saved.map((s) => [s.id, s])) },
  friendsCache: { data: { friends, following: [], next: { friends: null, following: null } }, fetchedAt: Date.now(), error: null },
  feedCache: { feed: { entries: [] }, fetchedAt: Date.now(), error: null },
  squad: { squad: null, invite: null, error: null },
});

const later = (ms: number, run: () => void) => setTimeout(run, ms);
const items = () => local.likes.items as Record<string, any>;
const put = (r: any) => (set({ likes: { version: 1, items: { ...items(), [r.id]: r } } }), r);
const drop = (id: string) => { const { [id]: record, ...rest } = items(); set({ likes: { version: 1, items: rest } }); return record ? { record, cover: null } : null; };
const squad = () => local.squad.squad as any;
const setSquad = (s: any) => (set({ squad: { squad: s, invite: null, error: null } }), { squad: s, invite: null });
const nextGame = () => after(view.game);
const changeMember = (id: string, v: any) => squad() && setSquad({ ...squad(), members: squad().members.map((m: any) => (m.user.id === id ? { ...m, ...v } : m)) });
const no = (code: string, message: string) => ({ ok: false, code, message });

function move() {
  const id = nextGame();
  setSquad({ ...squad(), game: { url: GAMES[id].url, title: GAMES[id].title }, moves: squad().moves + 1, members: squad().members.map((m: any) => ({ ...m, ready: false })) });
  demo.go({ page: "game", game: id });
}
function answer(m: BackgroundMessage): any {
  const here = GAMES[view.game];
  switch (m.type) {
    case "jamful:here": return { tabId: 1, page: view.page === "game" ? { url: here.url, title: here.title, iconUrl: null, cover: here.cover } : null, isGame: true, likeId: Object.values(items()).find((r) => r.url === here.url)?.id ?? null };
    case "jamful:random": { const id = nextGame(); demo.go({ page: "game", game: id }); return { url: GAMES[id].url }; }
    case "jamful:open": { const id = IDS.find((g) => m.url.startsWith(GAMES[g].url)); if (id) demo.go({ page: "game", game: id }); else demo.profile(); return null; }
    case "jamful:like": return put(like(view.game, 0, false));
    case "jamful:unlike": return drop(m.id);
    case "jamful:restore-like": return put(m.removed.record);
    case "jamful:update-like": return put({ ...items()[m.id], ...m.patch });
    case "jamful:curate": return put({ ...items()[m.id], curatedAt: m.curated ? (m.since ?? Date.now()) : null });
    case "jamful:get-discover": return { games: [] };
    case "jamful:get-friend-code": return "PLAY2WAV";
    case "jamful:add-friend": return no("friend_code_not_found", "No one has that code.");
    case "jamful:find-person": return no("user_not_found", "No one has that username.");
    case "jamful:remove-friend": { const d = local.friendsCache.data; set({ friendsCache: { ...local.friendsCache, data: { ...d, friends: d.friends.filter((f: any) => f.id !== m.userId) } } }); return null; }
    case "jamful:set-hidden": { const me = { ...local.account.me, hidden: m.hidden }; set({ account: { ...local.account, me } }); return me; }
    case "jamful:set-avatar": keep(KEY, m.avatar); set({ avatar: { packed: m.avatar, dirty: false } }); return null;
    case "jamful:search-people": return { people: [], next: null };
    case "jamful:squad-sync": return { squad: squad(), invite: null };
    case "jamful:squad-invite": {
      const user = friends.find((f) => f.id === m.userId)!;
      const was = squad() ?? { id: "s", game: { url: here.url, title: here.title }, moves: 0, members: [{ user: you(), ready: false, away: false }], invited: [] };
      later(1500 + Math.random() * 900, () => { if (!squad()?.invited.some((u: any) => u.id === user.id)) return; setSquad({ ...squad(), invited: squad().invited.filter((u: any) => u.id !== user.id), members: [...squad().members, { user, ready: false, away: false }] }); });
      return setSquad({ ...was, invited: [...was.invited, user] });
    }
    case "jamful:squad-ready": {
      changeMember("you", { ready: m.ready });
      if (!m.ready) return { squad: squad(), invite: null };
      const others = squad().members.filter((x: any) => x.user.id !== "you");
      if (!others.length) { move(); return { squad: squad(), invite: null }; }
      const stillOn = () => squad()?.members.find((x: any) => x.user.id === "you")?.ready;
      others.forEach((o: any, i: number) => later(700 * (i + 1), () => stillOn() && changeMember(o.user.id, { ready: true })));
      later(700 * others.length + 650, () => stillOn() && move());
      return { squad: squad(), invite: null };
    }
    case "jamful:squad-leave": return setSquad(null);
    case "jamful:delete-account": case "jamful:sign-out": location.reload(); return null;
    case "jamful:refresh-me": return local.account.me;
    case "jamful:sign-in": case "jamful:oauth-start": case "jamful:claim-username": case "jamful:check-username": case "jamful:disconnect-bluesky":
      return no("invalid_request", "Only in the extension.");
    default: return null;
  }
}
export const browser: any = {
  storage: { local: { get: async (k: any) => pick(local, k), set: async (v: any) => set(v) }, session: { get: async (k: any) => pick(session, k), set: async (v: any) => void Object.assign(session, v), remove: async (k: string) => void delete session[k] }, onChanged },
  runtime: { getURL: (p: string) => `demo:/${p}`, sendMessage: async (m: BackgroundMessage) => { await new Promise((r) => setTimeout(r, 40)); const d = answer(m); return d?.ok === false ? d : { ok: true, data: structuredClone(d ?? null) }; } },
  tabs: {
    query: async (q: any) => (q.url ? [] : [{ id: 1 }]), onUpdated, onActivated: event(),
    create: async ({ url }: any) => { if (url.includes("avatar")) demo.go({ page: "avatar" }); else if (url.includes("library")) demo.go({ page: "games" }); },
  },
};

// ---- The story: each chapter sets the scene, then uses the popup's own buttons ----
const $ = (s: string) => document.querySelector<HTMLElement>(`.popup ${s}`);
const byText = (t: string) => [...document.querySelectorAll<HTMLElement>(".popup main button")].find((b) => b.textContent?.trim() === t || b.textContent?.trim().startsWith(t));
export const TARGET: Record<Step, () => HTMLElement | null | undefined> = {
  top: () => null, random: () => byText("Random game") ?? byText("Ready"), save: () => byText("Save"), show: () => $('[aria-label="Curated"]'),
  friends: () => $('[aria-label^="Play "]')?.parentElement, squad: () => $(".jam-row"), avatar: () => $('[aria-label="Avatar studio"]'),
};
let timers: number[] = [];
const stop = () => { timers.forEach(clearTimeout); timers = []; };
const at = (ms: number, run: () => void) => timers.push(window.setTimeout(run, ms));
const press = (find: () => HTMLElement | null | undefined) => { const el = find(); if (!el) return; el.animate([{ scale: "1" }, { scale: "0.93" }, { scale: "1" }], { duration: 260, easing: "ease-out" }); at(120, () => el.click()); };
const feed = (entries: ReturnType<typeof playing>[]) => set({ feedCache: { feed: { entries }, fetchedAt: Date.now(), error: null } });
const ON = [playing("gus", "friendly-fire-dept"), playing("priya", "longdrift"), playing("sam", "seventh-wave")];
const member = (user: any) => ({ user, ready: false, away: false });
/** Back to Home in the popup, whatever was opened there. */
const home = () => { document.querySelectorAll(".popup dialog[open]").forEach((d) => d.dispatchEvent(new Event("cancel", { cancelable: true }))); for (let i = 0; i < 3; i++) $('[aria-label="Back"]')?.click(); };
const phone = matchMedia("(max-width: 859px)");
export const tour = {
  stop,
  enter(step: Step) {
    stop(); home(); dismissToast();
    if (local.squad.squad) setSquad(null);
    if (view.page !== "game") demo.go({ page: "game" });
    const here = view.game;
    if (step === "top" || step === "random" || step === "save" || step === "show") feed([]);
    if (step === "random") for (const ms of [1100, 3700, 6300]) at(ms, () => press(TARGET.random));
    if (step === "save") { if (items()[here]) drop(here); at(1100, () => press(TARGET.save)); }
    if (step === "show") { put(like(here, 0, false)); at(1200, () => press(TARGET.show)); at(2300, () => demo.go({ page: "profile" })); }
    if (step === "friends") { feed([]); ON.forEach((_, i) => at(450 + i * 420, () => feed(ON.slice(0, i + 1)))); at(3300, () => press(() => $('[aria-label^="Play "]'))); }
    if (step === "squad") {
      feed(ON); setSquad({ id: "s", game: { url: GAMES[here].url, title: GAMES[here].title }, moves: 0, members: [member(you())], invited: [] });
      friends.forEach((f, i) => at(500 + i * 420, () => squad() && setSquad({ ...squad(), members: [...squad().members, member(f)] })));
      at(3200, () => press(TARGET.random));
    }
    if (step === "avatar") { feed(ON); if (!phone.matches) at(1000, () => press(TARGET.avatar)); }
  },
};
