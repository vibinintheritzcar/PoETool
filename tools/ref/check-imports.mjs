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
