import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { deflateSync } from "node:zlib";
import { PobEngine } from "../../packages/engine/src/runtime.ts";
import { engineDir, goldenDir } from "../pipeline/paths.mjs";
import { readPobFiles } from "../pipeline/pob-files.mjs";

const { default: create } = await import(pathToFileURL(join(engineDir, "wasm/pob-lua.mjs")).href);
const engine = await PobEngine.boot(create, readPobFiles(), readFileSync(join(engineDir, "lua/host.lua"), "utf8"), {
  print: () => {},
  printErr: () => {},
});
const builds = join(goldenDir, "builds");
const fixture = readdirSync(builds)
  .filter((file) => file.endsWith(".xml"))
  .sort()[0];
assert(fixture, "The import check needs a golden build.");
const xml = readFileSync(join(builds, fixture), "utf8");
const code = (text) => deflateSync(text).toString("base64url");

engine.call("load_code", code(xml));
const original = JSON.parse(engine.call("summary"));
assert(original.treeVersion);
const unsupported = xml.replace(/(<Spec\b[^>]*\btreeVersion=")[^"]+/, "$1future");
assert.notEqual(unsupported, xml, "The fixture needs a tree version to replace.");
assert.throws(() => engine.call("load_code", code(unsupported)), /POETOOL_UNSUPPORTED_TREE/);
assert.throws(() => engine.call("load_code", code("This is not a PoB build.")), /Invalid Path of Building XML/);
assert.throws(() => engine.call("load_code", " ".repeat(1024 * 1024 + 1)), /POETOOL_BUILD_TOO_LARGE/);
assert.throws(() => engine.call("load_code", code(" ".repeat(8 * 1024 * 1024 + 1))), /POETOOL_BUILD_TOO_LARGE/);
assert.deepEqual(JSON.parse(engine.call("summary")), original);
engine.call("load_code", engine.call("export_code"));
assert.deepEqual(JSON.parse(engine.call("summary")), original);
console.log("Valid build import/export round-trips, and unsupported builds leave the loaded build intact.");

const measured = JSON.parse(
  engine.call(
    "whatif",
    JSON.stringify({
      kind: "gear",
      slot: "Ring 1",
      base: "Ruby Ring",
      mods: ["+5% to maximum Lightning Resistance"],
    }),
  ),
);
assert.equal(measured.after.LightningResist, measured.before.LightningResist);
assert.equal(measured.after.MissingLightningResist, measured.before.MissingLightningResist + 5);
assert.deepEqual(JSON.parse(engine.call("summary")), original);
console.log("PoB measures a changed resistance cap independently of the unchanged resistance value.");

// Hover details: PoB's own tooltips build for a passive, an item and a gem, keep PoB's text
// without desktop-only hints, and leave the build unchanged.
const tooltip = (request) => JSON.parse(engine.call("tooltip", JSON.stringify(request)));
const plain = (lines) => lines.filter((l) => l.text).map((l) => l.text.replace(/\^x[0-9a-fA-F]{6}|\^\d/g, ""));
const details = JSON.parse(engine.call("details"));
const allocated = JSON.parse(engine.call("allocated_nodes"));
const notable = allocated.find((id) => plain(tooltip({ kind: "node", id }).lines).some((t) => /will give you|No changes from/.test(t)));
assert(notable, "A passive tooltip should include PoB's stat differences.");
const item = details.gear[0];
assert(item, "The fixture needs equipped gear.");
const itemText = plain(tooltip({ kind: "item", slot: item.slot }).lines);
assert(
  itemText.some((t) => t.includes(item.base)),
  "An item tooltip should name the item's base type.",
);
const skill = details.skills.find((s) => s.main) ?? details.skills[0];
assert(skill && skill.group, "The fixture needs a skill with its socket group.");
const gemText = plain(tooltip({ kind: "gem", group: skill.group, name: skill.skill }).lines);
assert(
  gemText.some((t) => t.trim() === skill.skill),
  "A gem tooltip should start with the gem's name.",
);
for (const text of [...plain(tooltip({ kind: "node", id: notable }).lines), ...itemText, ...gemText]) {
  assert(!/^\s*Tip:/.test(text), `Desktop hint left in a tooltip: ${text}`);
}
assert.throws(() => tooltip({ kind: "item", slot: "No Such Slot" }), /Nothing is equipped/);
assert.deepEqual(JSON.parse(engine.call("summary")), original);
console.log("PoB's tooltips build for a passive, an item and a gem without changing the build.");

// Content newer than this PoB version: PoB drops an item with an unknown base, keeps an unknown gem
// without data and skips an unknown passive, without an error. missing() lists them, and lists
// nothing for a build PoB knows completely.
assert.deepEqual(JSON.parse(engine.call("missing")), { gems: [], items: [], passives: 0 });
const lines = xml.replace(/(<Spec\b[^>]*\bnodes=")/, "$1999991,").split("\n");
// A gem: an id and name PoB has never seen.
const gemName = skill.supports[0] ?? skill.skill;
const gemLine = lines.findIndex((l) => l.includes("<Gem ") && l.includes(`nameSpec="${gemName}"`));
assert(gemLine >= 0, `The fixture needs the gem ${gemName}.`);
lines[gemLine] = lines[gemLine]
  .replace(/gemId="[^"]*"/, 'gemId="Metadata/Items/Gems/SkillGemFromTheFuture"')
  .replace(/variantId="[^"]*"/, 'variantId="FromTheFuture"')
  .replace(/skillId="[^"]*"/, 'skillId="FromTheFuturePlayer"')
  .replace(`nameSpec="${gemName}"`, 'nameSpec="From the Future"');
// An equipped rare on a base PoB has never seen (item text: Rarity, name, base).
const rare = details.gear.find((g) => g.rarity === "RARE" && !g.slot.startsWith("Weapon"));
assert(rare, "The fixture needs an equipped rare.");
const slotLine = lines.find((l) => l.includes("<Slot ") && l.includes(`name="${rare.slot}"`));
const itemId = slotLine?.match(/itemId="(\d+)"/)?.[1];
const itemLine = lines.findIndex((l) => l.trim() === `<Item id="${itemId}">`);
assert(itemLine >= 0 && /Rarity: RARE/.test(lines[itemLine + 1]), `The fixture's ${rare.slot} should be a rare.`);
lines[itemLine + 3] = "Band of Tomorrow";
const newer = lines.join("\n");
engine.call("load_code", code(newer));
const missing = JSON.parse(engine.call("missing"));
assert.deepEqual(missing.items, [{ slot: rare.slot, name: "Band of Tomorrow" }]);
assert.deepEqual(missing.gems, ["From the Future"]);
assert.equal(missing.passives, 1);
const disabled = lines.map((line, index) => (index === gemLine ? line.replace('enabled="true"', 'enabled="false"') : line));
assert.notEqual(disabled[gemLine], lines[gemLine], "The test fixture's unrecognised gem must start enabled.");
engine.call("load_code", code(disabled.join("\n")));
assert.deepEqual(JSON.parse(engine.call("missing")), { ...missing, gems: [] });
engine.call("load_code", code(xml));
assert.deepEqual(JSON.parse(engine.call("missing")), { gems: [], items: [], passives: 0 });
console.log("Items, gems and passives newer than this PoB version are reported, and a known build reports none.");

// The ranked next steps: each kind measures real options and leaves the build unchanged.
engine.call("load_code", code(xml));
const rankBase = JSON.parse(engine.call("summary"));
const rank = (request) => JSON.parse(engine.call("rank", JSON.stringify(request)));
const gems = rank({ kind: "gems" });
assert(gems.options.length > 10, "Supports that fit the main skill are measured.");
assert(gems.options.every((o) => o.name && o.family && typeof o.after.CombinedDPS === "number"));
const passives = rank({ kind: "passives", maxCost: 6 });
assert(passives.options.length > 0 && passives.options.every((o) => o.cost >= 1 && o.cost <= 6 && o.path.length === o.cost));
const ownGear = JSON.parse(engine.call("details")).gear.filter((g) => g.raw);
assert(ownGear.length > 0, "Details carry each item's text.");
const sameGear = rank({ kind: "gear", gear: ownGear.map((g) => ({ slot: g.slot, raw: g.raw })) });
assert(sameGear.options.length > 0);
for (const o of sameGear.options)
  assert.equal(o.after.CombinedDPS, sameGear.before.CombinedDPS, `Re-equipping your own ${o.slot} changes nothing.`);
const fixes = rank({ kind: "fixes", fixes: [{ element: "Chaos", amount: 10 }] });
assert(
  fixes.options.length <= 1 &&
    fixes.options.every((o) => o.line === "+10% to Chaos Resistance" && o.after.ChaosResist > fixes.before.ChaosResist),
);
assert.throws(() => engine.call("rank", JSON.stringify({ kind: "nonsense" })), /Unknown rank kind/);
assert.deepEqual(JSON.parse(engine.call("summary")), rankBase);
console.log("Ranking measures supports, passives, items and resistance fixes without changing the build.");

// The character check-up: PoB's own conditions, read-only. Lowering the main skill gem's level
// makes the gem check fire with PoB's "character level" gem level.
const checkupBase = engine.call("summary");
const checkup = JSON.parse(engine.call("checkup"));
assert(Array.isArray(checkup));
for (const c of checkup) assert(["attribute", "reserved", "cost", "movement", "gem"].includes(c.kind), `Unknown check ${c.kind}`);
assert.equal(engine.call("summary"), checkupBase);
const lowGem = xml.replace(/(<Gem\b(?=[^>]*\bskillId="(?!Support)[^"]*")[^>]*\blevel=")(\d+)/, "$11");
if (lowGem !== xml) {
  engine.call("load_code", code(lowGem));
  const lowered = JSON.parse(engine.call("checkup")).filter((c) => c.kind === "gem");
  assert(
    lowered.some((c) => c.gemLevel === 1 && c.usable > 3),
    "A level 1 skill gem on a high-level character is flagged.",
  );
  engine.call("load_code", code(xml));
}
console.log("The check-up reports PoB's own warnings and under-levelled gems without changing the build.");

// The bundled example builds are real PoB codes: they must load with this PoB version.
for (const role of ["character", "target"]) {
  const example = readFileSync(join(import.meta.dirname, "../../apps/web/public/examples", `${role}.txt`), "utf8").trim();
  engine.call("load_code", example);
  const summary = JSON.parse(engine.call("summary"));
  assert(summary.level > 0 && summary.stats.Life > 0, `The example ${role} loads with real numbers.`);
}
console.log("The bundled example character and target load with this PoB version.");

// Steps applied together: one change applied alone equals rank's measurement of it, several are
// measured together, the exported code reloads with the same numbers, and the build is unchanged.
engine.call("load_code", code(xml));
const applyBase = engine.call("summary");
const apply = (changes) => JSON.parse(engine.call("apply", JSON.stringify({ changes })));
const gemRank = JSON.parse(engine.call("rank", JSON.stringify({ kind: "gems" })));
const passiveRank = JSON.parse(engine.call("rank", JSON.stringify({ kind: "passives", maxCost: 6 })));
const firstGem = gemRank.options[0];
const firstPassive = passiveRank.options[0];
assert(firstGem && firstPassive, "The fixture needs a support and a passive to apply.");
const gemChange = { kind: "gem", skill: gemRank.skill, add: firstGem.name, remove: gemRank.replaces };
assert.equal(apply([gemChange]).after.CombinedDPS, firstGem.after.CombinedDPS, "Applying one support equals its measurement.");
assert.equal(
  apply([{ kind: "passive", id: firstPassive.id }]).after.CombinedDPS,
  firstPassive.after.CombinedDPS,
  "Applying one passive equals its measurement.",
);
const fixSlot = ["Helmet", "Gloves", "Boots", "Belt"].find((slot) =>
  details.gear.some((g) => g.slot === slot && !/UNIQUE|RELIC/.test(g.rarity)),
);
const together = apply([
  gemChange,
  { kind: "passive", id: firstPassive.id },
  ...(fixSlot ? [{ kind: "fix", slot: fixSlot, line: "+10% to Chaos Resistance" }] : []),
  { kind: "gem", add: "Not A Gem" },
]);
assert.equal(together.skipped.length, 1, "Only the unknown gem is left out.");
if (fixSlot) assert.equal(together.after.ChaosResist, together.before.ChaosResist + 10, "A fix adds its resistance.");
assert.equal(engine.call("summary"), applyBase, "Applying steps leaves the build unchanged.");
engine.call("load_code", together.code);
assert.equal(
  JSON.parse(engine.call("summary")).stats.CombinedDPS,
  together.after.CombinedDPS,
  "The exported code has the combined numbers.",
);
engine.call("load_code", code(xml));
console.log("Steps apply together with PoB's own numbers, export as a PoB code, and leave the build unchanged.");

// Supports are ranked in chunks; together the chunks are exactly the full list.
const allGems = JSON.parse(engine.call("rank", JSON.stringify({ kind: "gems" })));
const chunked = [];
for (let from = 1; from <= allGems.total; from += 40)
  chunked.push(...JSON.parse(engine.call("rank", JSON.stringify({ kind: "gems", from, count: 40 }))).options);
assert.equal(allGems.options.length, allGems.total);
assert.deepEqual(chunked, allGems.options);
console.log(`Support ranking in chunks matches the full list (${allGems.total} supports).`);

// The in-game Build Planner export follows GGG's documented Build object.
const plannerBase = engine.call("summary");
const planner = JSON.parse(engine.call("planner_build", JSON.stringify({ name: "Check" })));
assert.equal(planner.name, "Check");
assert(
  planner.skills.length > 0 &&
    planner.skills.every((s) => s.id.startsWith("Metadata/") && (s.support_skills ?? []).every((id) => id.startsWith("Metadata/"))),
);
const inventories = new Set(["Weapon1", "BodyArmour1", "Boots1", "Helm1", "Gloves1", "Belt1", "Ring1", "Ring2", "Amulet1"]);
assert(planner.inventory_slots.every((s) => inventories.has(s.inventory_id) && (s.unique_name || s.additional_text)));
assert(!planner.passives, "Passives are left out: their PassiveSkills ids aren't available.");
assert.equal(engine.call("summary"), plannerBase);
console.log("The Build Planner export uses documented ids and leaves the build unchanged.");

// A guide with several stages: PoB opens the chosen one, and the build in the engine stays as it was (D29).
{
  const xml = readFileSync(join(builds, "10-warrior-warbringer-armour-breaker.xml"), "utf8");
  const spec = xml.match(/<Spec [\s\S]*?<\/Spec>/)[0];
  const early = spec
    .replace(/nodes="([^"]*)"/, (_, n) => `nodes="${n.split(",").slice(0, 25).join(",")}"`)
    .replace("<Spec ", '<Spec title="Early" ');
  const staged = xml
    .replace(spec, early + "\n" + spec.replace("<Spec ", '<Spec title="Endgame" '))
    .replace('<Tree activeSpec="1">', '<Tree activeSpec="2">');
  engine.call("load_code", code(staged));
  const base = engine.call("summary");
  const stages = JSON.parse(engine.call("stages"));
  assert.deepEqual(stages.loadouts, ["Early", "Endgame"]);
  assert.equal(stages.specs.length, 2);
  const earlyCode = engine.call("choose_stage", JSON.stringify({ loadout: "Early" }));
  assert.equal(engine.call("summary"), base);
  engine.call("load_code", earlyCode);
  assert(JSON.parse(engine.call("summary")).stats.Life < JSON.parse(base).stats.Life, "The early stage has fewer passives.");
  console.log("Choosing a guide's stage opens that stage and leaves the guide unchanged.");
}
