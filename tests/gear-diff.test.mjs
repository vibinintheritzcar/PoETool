import assert from "node:assert/strict";
import test from "node:test";
import { diffBuilds, diffIsEmpty, summarizeDiff } from "../apps/web/src/data/diff.ts";

const build = (mods, gear = {}) => ({
  gear: [{ slot: "Left ring", rarity: "rare", name: "Ring", base: "Ruby Ring", mods, ...gear }],
  allocated: [123],
});

test("one-to-one roll changes retain the original text, and new mods are listed separately", () => {
  const diff = diffBuilds(
    build(["+10% to Fire Resistance", "Adds 3 to 7 Fire Damage", "+20 to maximum Life"]),
    build(["+35% to Fire Resistance", "Adds 5 to 9 Fire Damage", "+25 to maximum Mana"]),
  );
  assert.equal(diffIsEmpty(diff), false);
  assert.match(summarizeDiff(diff).gear.summary, /1 gear slot differs/);
  assert.deepEqual(diff.gear[0].rolls, [
    { yours: "+10% to Fire Resistance", theirs: "+35% to Fire Resistance" },
    { yours: "Adds 3 to 7 Fire Damage", theirs: "Adds 5 to 9 Fire Damage" },
  ]);
  assert.deepEqual(diff.gear[0].lacking, ["+25 to maximum Mana"]);
  assert.deepEqual(diff.gear[0].extra, ["+20 to maximum Life"]);
});

test("exact duplicates match first, and ambiguous rolls and different units are left unpaired", () => {
  const mine = build(["+10% to Fire Resistance", "+20% to Fire Resistance", "+30% to Fire Resistance", "+5 to Strength"]);
  const theirs = build(["+20% to Fire Resistance", "+40% to Fire Resistance", "+50% to Fire Resistance", "+5% to Strength"]);
  const { rolls, lacking, extra } = diffBuilds(mine, theirs).gear[0];
  assert.deepEqual(rolls, []);
  assert.deepEqual(lacking, ["+40% to Fire Resistance", "+50% to Fire Resistance", "+5% to Strength"]);
  assert.deepEqual(extra, ["+10% to Fire Resistance", "+30% to Fire Resistance", "+5 to Strength"]);
});

test("base swaps and rolls on the same unique are differences, and unreadable gear stays unknown", () => {
  assert.equal(diffBuilds(build([]), build([], { base: "Sapphire Ring" })).gear.length, 1);
  const unique = { rarity: "unique", name: "Fixture Unique" };
  assert.equal(diffBuilds(build(["+10 to Strength"], unique), build(["+20 to Strength"], unique)).gear[0].rolls.length, 1);
  const unavailable = diffBuilds({ allocated: [123] }, build([]));
  assert.equal(diffIsEmpty(unavailable), false);
  assert.match(summarizeDiff(unavailable).gear.summary, /unavailable/);
});

test("a unique swap is one change, and a unique's own mods aren't listed as differences", () => {
  const unique = { rarity: "unique", name: "Fixture Unique" };
  const toUnique = diffBuilds(build(["+20 to maximum Life"]), build(["+10 to Strength", "+30% to Cold Resistance"], unique)).gear[0];
  assert.equal(toUnique.kind, "unique");
  assert.deepEqual([toUnique.lacking, toUnique.extra, toUnique.rolls], [[], [], []]);
  const fromUnique = diffBuilds(build(["+10 to Strength"], unique), build(["+20 to maximum Life"])).gear[0];
  assert.equal(fromUnique.kind, "mods");
  assert.deepEqual(fromUnique.lacking, ["+20 to maximum Life"]);
  assert.deepEqual(fromUnique.extra, []);
});
