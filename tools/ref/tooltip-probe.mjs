// Development probe: prints PoB's hover tooltips for a build, as the app gets them.
// node tools/ref/tooltip-probe.mjs <file with a PoB code> [node id ...]
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { performance } from "node:perf_hooks";
import { engineDir } from "../pipeline/paths.mjs";
import { readPobFiles } from "../pipeline/pob-files.mjs";
import { PobEngine } from "../../packages/engine/src/runtime.ts";

const [codeFile, ...nodeIds] = process.argv.slice(2);
if (!codeFile) throw new Error("Usage: node tools/ref/tooltip-probe.mjs <code file> [node id ...]");

const { default: createPobLua } = await import(pathToFileURL(join(engineDir, "wasm", "pob-lua.mjs")).href);
const hostLua = readFileSync(join(engineDir, "lua", "host.lua"), "utf8");
const engine = await PobEngine.boot(createPobLua, readPobFiles(), hostLua, { print: () => {}, printErr: () => {} });
engine.call("load_code", readFileSync(codeFile, "utf8").trim());

const plain = (text) => text.replace(/\^x[0-9a-fA-F]{6}|\^\d/g, "");
function show(request) {
  const t = performance.now();
  const result = JSON.parse(engine.call("tooltip", JSON.stringify(request)));
  console.log(`\n=== ${JSON.stringify(request)} (${(performance.now() - t).toFixed(0)} ms${result.header ? `, ${result.header}` : ""})`);
  for (const line of result.lines) console.log(line.separator ? "  ----" : `  [${line.size}${line.italic ? "i" : ""}] ${plain(line.text)}`);
  if (result.skill) console.log(`  (+ skill tooltip, ${result.skill.length} lines)`);
}

const details = JSON.parse(engine.call("details"));
const allocated = JSON.parse(engine.call("allocated_nodes"));
for (const id of nodeIds.length ? nodeIds.map(Number) : allocated.slice(0, 2)) show({ kind: "node", id });
for (const g of details.gear.slice(0, 2)) show({ kind: "item", slot: g.slot });
const skill = details.skills.find((s) => s.main) ?? details.skills[0];
if (skill) {
  show({ kind: "gem", group: skill.group, name: skill.skill });
  if (skill.supports[0]) show({ kind: "gem", group: skill.group, name: skill.supports[0] });
}
