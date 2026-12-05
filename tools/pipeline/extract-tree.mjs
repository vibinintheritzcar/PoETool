// Extracts a compact passive tree catalogue for the UI.
// Node positions come from PoB2 itself (booted in the WebAssembly engine), so the layout
// always matches PoB's own processing of tree.lua, ascendancy placement included.
// Output: apps/web/public/catalog/tree-<version>.json and tree-latest.json
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { repoRoot, engineDir } from "./paths.mjs";
import { readPobFiles } from "./pob-files.mjs";
import { PobEngine } from "../../packages/engine/src/runtime.ts";

const EXTRACT_LUA = `
local json = require("dkjson")
local tree = build.spec.tree
local kinds = { ClassStart = "start", AscendClassStart = "start", Keystone = "keystone", Socket = "jewel", Notable = "notable" }
local nodes, links = { }, { }
local ids = { }
for id, node in pairs(tree.nodes) do
	if node.group and node.type ~= "OnlyImage" and node.x then ids[#ids + 1] = id end
end
table.sort(ids)
local kept = { }
for _, id in ipairs(ids) do kept[id] = true end
for _, id in ipairs(ids) do
	local node = tree.nodes[id]
	nodes[#nodes + 1] = {
		id = id,
		x = math.floor(node.x + 0.5),
		y = math.floor(node.y + 0.5),
		k = kinds[node.type] or (node.isAttribute and "attribute") or "normal",
		n = node.dn or "",
		s = node.sd or { },
		a = node.ascendancyName,
	}
	for _, otherId in ipairs(node.linkedId or { }) do
		if kept[otherId] and id < otherId then links[#links + 1] = { id, otherId } end
	end
end
return json.encode({ version = build.spec.treeVersion, nodes = nodes, links = links })
`;

const { default: createPobLua } = await import(pathToFileURL(join(engineDir, "wasm", "pob-lua.mjs")).href);
const hostLua = readFileSync(join(engineDir, "lua", "host.lua"), "utf8");
const engine = await PobEngine.boot(createPobLua, readPobFiles(), hostLua, { print: () => {}, printErr: () => {} });
const tree = JSON.parse(engine.call("eval", EXTRACT_LUA));

const main = tree.nodes.filter((n) => !n.a);
const bounds = {
  minX: Math.min(...main.map((n) => n.x)),
  minY: Math.min(...main.map((n) => n.y)),
  maxX: Math.max(...main.map((n) => n.x)),
  maxY: Math.max(...main.map((n) => n.y)),
};
for (const n of tree.nodes) {
  if (!Array.isArray(n.s)) n.s = []; // dkjson encodes empty tables as {}
  if (n.a === undefined) delete n.a;
}

const out = join(repoRoot, "apps", "web", "public", "catalog");
mkdirSync(out, { recursive: true });
const json = JSON.stringify({ version: tree.version, bounds, nodes: tree.nodes, links: tree.links });
writeFileSync(join(out, `tree-${tree.version}.json`), json);
writeFileSync(join(out, "tree-latest.json"), json);
console.log(`tree ${tree.version}: ${tree.nodes.length} nodes (${tree.nodes.length - main.length} ascendancy), ${tree.links.length} links, ${(json.length / 1e6).toFixed(1)} MB`);
