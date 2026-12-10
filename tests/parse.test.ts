import { test } from "node:test";
import assert from "node:assert/strict";
import { ItemParseError, parseItemText } from "../src/items/parse.ts";
import * as items from "../src/items/samples.ts";

test("rare ring: header, requirements, implicit, explicits, flags and note", () => {
  const item = parseItemText(items.RARE_RING);
  assert.equal(item.itemClass, "Rings");
  assert.equal(item.rarity, "Rare");
  assert.equal(item.name, "Doom Loop");
  assert.equal(item.baseType, "Lazuli Ring");
  assert.deepEqual(item.requirements, { level: 20 });
  assert.equal(item.itemLevel, 50);
  assert.deepEqual(item.mods[0], { text: "+24 to maximum Mana", kind: "implicit" });
  assert.deepEqual(
    item.mods.slice(1).map((m) => [m.kind, m.text]),
    [
      ["explicit", "+40 to maximum Life"],
      ["explicit", "+30% to Lightning Resistance"],
      ["explicit", "12% increased Rarity of Items found"],
    ],
  );
  assert.equal(item.corrupted, true);
  assert.equal(item.note, "~price 3 exalted");
});

test("magic wand with Ctrl+Alt+C: affixes, tiers, tags and granted skill", () => {
  const item = parseItemText(items.MAGIC_WAND_ADVANCED);
  assert.equal(item.name, "Glowing Withered Wand of the Spark");
  assert.equal(item.baseType, undefined);
  assert.deepEqual(item.requirements, { level: 11, int: 21 });
  assert.deepEqual(item.mods[0], { text: "Grants Skill: Level 3 Chaos Bolt", kind: "granted" });
  assert.deepEqual(item.mods[1], {
    kind: "explicit",
    affix: "prefix",
    name: "Glowing",
    tier: 4,
    tags: ["Damage", "Elemental", "Lightning", "Caster"],
    text: "Adds 1(1-2) to 9(8-10) Lightning Damage to Spells",
  });
  assert.equal(item.mods[2].affix, "suffix");
  assert.equal(item.mods[2].name, "of the Spark");
});

test("old-style requirements block, augmented properties, sockets and runes", () => {
  const item = parseItemText(items.ARMOUR_OLD_REQS);
  assert.deepEqual(item.requirements, { level: 1, str: 8 });
  assert.deepEqual(item.properties, [
    { label: "Quality", value: "+12%", augmented: true },
    { label: "Armour", value: "63", augmented: true },
  ]);
  assert.equal(item.sockets, "S S");
  assert.deepEqual(item.mods, [{ text: "+10 to Strength", kind: "rune" }]);
});

test("unique: the last text section is flavour", () => {
  const item = parseItemText(items.UNIQUE_BOOTS);
  assert.equal(item.mods.length, 4);
  assert.deepEqual(item.flavour, ["All the world is my home", "And every road leads back to it."]);
});

test("unique with Ctrl+Alt+C: one leftover text section is flavour", () => {
  const item = parseItemText(items.UNIQUE_ADVANCED);
  assert.deepEqual(
    item.mods.map((m) => m.text),
    ["+5(5-10) to Dexterity", "15% increased Movement Speed"],
  );
  assert.deepEqual(item.flavour, ["All the world is my home."]);
});

test("gem: tags, properties, requirement and description", () => {
  const item = parseItemText(items.GEM);
  assert.deepEqual(item.tags, ["Spell", "Projectile", "AoE", "Fire"]);
  assert.deepEqual(item.properties[0], { label: "Level", value: "5" });
  assert.equal(item.requirements.level, 9);
  assert.equal(item.mods.length, 0);
  assert.ok(item.description.includes("Deals 24 to 36 Fire Damage"));
  assert.ok(item.description.at(-1)!.startsWith("Place into"));
});

test("currency: stack size and description, no mods", () => {
  const item = parseItemText(items.CURRENCY);
  assert.deepEqual(item.properties, [{ label: "Stack Size", value: "3/20" }]);
  assert.equal(item.mods.length, 0);
  assert.equal(item.description[0], "Augments a Rare item with a new random modifier");
});

test("unidentified flag", () => {
  const item = parseItemText(items.UNIDENTIFIED);
  assert.equal(item.unidentified, true);
  assert.equal(item.mods.length, 0);
});

test("Windows line endings and surrounding whitespace", () => {
  const item = parseItemText(`  ${items.RARE_RING.replace(/\n/g, "\r\n")}\r\n`);
  assert.equal(item.name, "Doom Loop");
  assert.equal(item.mods.length, 4);
});

test("not an item", () => {
  assert.throws(() => parseItemText("hello there"), ItemParseError);
  assert.throws(() => parseItemText(""), ItemParseError);
});
