import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { parseItemText } from "../src/items/parse.ts";
import { describeTiers, formatRanges, modTiers, type ModTierData } from "../src/items/modTiers.ts";
import * as items from "../src/items/samples.ts";

const data = JSON.parse(readFileSync("public/data/mod-tiers.json", "utf8")) as ModTierData;

/** What plain Ctrl+C copies for an item pasted with Ctrl+Alt+C: no mod headers, no ranges. */
const toPlainCopy = (advanced: string) =>
  advanced.replace(/^\{.*\}\n/gm, "").replace(/(\d+(?:\.\d+)?)\(-?\d+(?:\.\d+)?-\d+(?:\.\d+)?\)/g, "$1");

/** Tier per line: the game's from Ctrl+Alt+C, ours from the same item copied with plain Ctrl+C. */
function compare(advanced: string) {
  const game = parseItemText(advanced);
  const plain = parseItemText(toPlainCopy(advanced));
  const ours = modTiers(data, plain);
  return plain.mods.map((m, i) => ({ text: m.text, game: game.mods[i].tier, ours: ours.get(i)?.tier }));
}

test("mod tiers: the belt's five mods get the game's own tiers", () => {
  const lines = compare(items.RARE_BELT_ADVANCED).filter((l) => l.game);
  assert.equal(lines.length, 5);
  for (const line of lines) assert.equal(line.ours, line.game, line.text);
});

test("mod tiers: the ring's mods, including a two-line mod, get the game's tiers", () => {
  const lines = compare(items.RARE_RING_ADVANCED).filter((l) => l.game);
  assert.deepEqual(
    lines.map((l) => [l.text, l.ours]),
    lines.map((l) => [l.text, l.game]),
  );
  // "of Warmth" rolls mana regeneration and light radius together: both lines are tier 3.
  assert.deepEqual(lines.filter((l) => /Mana Regeneration|Light Radius/.test(l.text)).map((l) => l.ours), [3, 3]);
});

test("mod tiers: range, affix and tier count for a plain paste", () => {
  const belt = parseItemText(items.RARE_BELT);
  const tiers = modTiers(data, belt);
  const life = belt.mods.findIndex((m) => m.text === "+161 to maximum Life");
  assert.deepEqual(tiers.get(life), { tier: 1, of: tiers.get(life)!.of, affix: "prefix", ranges: [[150, 174]] });
  assert.ok(tiers.get(life)!.of >= 10);
  // Implicits get nothing.
  assert.equal(tiers.get(0), undefined);
  assert.equal(tiers.size, 5);
  assert.ok(describeTiers(belt, tiers).includes("+161 to maximum Life: prefix, tier 1 of " + tiers.get(life)!.of + " (rolls 150–174)"));
});

test("mod tiers: nothing for lines no mod or more than one mod explains", () => {
  const ring = parseItemText(items.RARE_RING);
  const tiers = modTiers(data, ring);
  const text = (i: number) => ring.mods[i].text;
  const shown = [...tiers.keys()].map(text);
  // 12% rarity fits both a prefix and a suffix ladder on rings: no guess.
  assert.ok(!shown.includes("12% increased Rarity of Items found"));
  assert.ok(shown.includes("+40 to maximum Life"));
  // A value outside every range gets nothing.
  const odd = parseItemText(items.RARE_RING.replace("+40 to maximum Life", "+4000 to maximum Life"));
  assert.ok(![...modTiers(data, odd).keys()].map((i) => odd.mods[i].text).includes("+4000 to maximum Life"));
});

test("mod tiers: Ctrl+Alt+C items, uniques and unknown bases are left alone", () => {
  assert.equal(modTiers(data, parseItemText(items.RARE_BELT_ADVANCED)).size, 0);
  assert.equal(modTiers(data, parseItemText(items.UNIQUE_BOOTS)).size, 0);
  assert.equal(modTiers(data, parseItemText(items.RARE_BELT.replace("Ornate Belt", "Made-up Belt"))).size, 0);
});

test("mod tiers: magic items find their base inside the name", () => {
  const magic = parseItemText(`Item Class: Belts
Rarity: Magic
Hale Ornate Belt
--------
Item Level: 10
--------
+15 to maximum Life`);
  const t = modTiers(data, magic).get(0);
  assert.equal(t?.affix, "prefix");
  assert.deepEqual(t?.ranges, [[10, 19]]);
  assert.equal(t?.tier, t?.of);
});

test("mod tiers: formatRanges", () => {
  assert.equal(formatRanges([[40, 59]]), "40–59");
  assert.equal(formatRanges([[1, 1], [7, 10]]), "1 to 7–10");
  assert.equal(formatRanges([[2, 2]]), "");
});

test("mod tiers: the data file stays small", () => {
  const size = readFileSync("public/data/mod-tiers.json").length;
  assert.ok(size < 200_000, `mod-tiers.json is ${size} bytes`);
});

test("mod tiers: the Loot verdict is told the tiers", async () => {
  const { tierNotes } = await import("../src/ai/verdict.ts");
  const notes = tierNotes(items.RARE_BELT, data);
  assert.match(notes[0], /T1 is the best/);
  assert.ok(notes.some((n) => n.startsWith("- +161 to maximum Life: prefix, tier 1 of")));
  assert.deepEqual(tierNotes(items.RARE_BELT_ADVANCED, data), []);
  assert.deepEqual(tierNotes("not an item", data), []);
});
