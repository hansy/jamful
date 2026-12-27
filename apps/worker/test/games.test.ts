import { RANDOM_BATCH, type RandomGamesResponse } from "@jamful/shared";
import { env } from "cloudflare:test";
import { expect, it } from "vitest";
import { api, approveGames } from "./helpers";

const random = async () => (await api<RandomGamesResponse>("GET", "/v2/random")).body.games;

it("serves only approved games at random, without an account", async () => {
  expect(await random()).toEqual([]);
  const approved = await approveGames(RANDOM_BATCH + 10);
  const urls = (await random()).map((game) => game.url);
  expect(new Set(urls).size).toBe(RANDOM_BATCH);
  expect(urls.every((url) => approved.includes(url))).toBe(true);

  await env.JAMFUL_D1.prepare("UPDATE games SET status = 'rejected' WHERE url NOT IN (?, ?)").bind(...approved.slice(0, 2)).run();
  expect((await random()).map((game) => game.url).sort()).toEqual(approved.slice(0, 2));
});
