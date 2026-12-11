import assert from "node:assert/strict";
import { test } from "node:test";
import { leagueSlug, ninjaUrl, toAnswer } from "../src/data/prices.ts";

test("price answers link to the item's page on poe.ninja", () => {
  const list = { league: "Runes of Aldur", slug: "runesofaldur", updated: "", exalted: 538, prices: {} };
  assert.equal(
    toAnswer("Exalted Orb", { v: 0.002, cat: "Currency", id: "exalted-orb" }, list, true).url,
    "https://poe.ninja/poe2/economy/runesofaldur/currency/exalted-orb",
  );
  assert.equal(
    ninjaUrl("Omen of Sinistral Erasure", { cat: "Ritual", id: "omen-of-sinistral-erasure" }, list),
    "https://poe.ninja/poe2/economy/runesofaldur/omens/omen-of-sinistral-erasure",
    "API category names differ from page addresses",
  );
  assert.equal(ninjaUrl("Redbeak", { cat: "UniqueWeapons", base: "Shortsword" }, list), "https://poe.ninja/poe2/economy/runesofaldur/unique-weapons/redbeak-shortsword", "no id: name and base, as poe.ninja names uniques");
  assert.equal(ninjaUrl("Divine Orb", { cat: "Currency" }, list), "https://poe.ninja/poe2/economy/runesofaldur/currency/divine-orb");
  assert.equal(ninjaUrl("x", { cat: "Unknown" }, list), undefined);
});

test("league address names, given or worked out", () => {
  assert.equal(leagueSlug({ league: "Runes of Aldur" }), "runesofaldur");
  assert.equal(leagueSlug({ league: "HC Runes of Aldur" }), "runesofaldurhc");
  assert.equal(leagueSlug({ league: "Hardcore" }), "hardcore");
  assert.equal(leagueSlug({ league: "Standard", slug: "standard" }), "standard");
});
