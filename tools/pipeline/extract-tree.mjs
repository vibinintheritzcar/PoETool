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

-- Frame sets (PoB's node.overlay: the ring art for allocated, allocatable and open passives).
local frames, frameIndex = { }, { }
local function frameSet(overlay)
	if not overlay or not overlay.alloc then return nil end
	local key = overlay.alloc .. "|" .. (overlay.path or "") .. "|" .. (overlay.unalloc or "")
	if not frameIndex[key] then
		frames[#frames + 1] = { overlay.alloc, overlay.path or overlay.alloc, overlay.unalloc or overlay.alloc }
		frameIndex[key] = #frames - 1
	end
	return frameIndex[key]
end

-- Arcs, as PoB's PassiveTree:BuildConnector draws them: around the group's centre when both
-- passives share an orbit, or on the connection's own orbit radius. Everything else is straight.
local arcs = { }
local function arcKey(a, b) if a < b then return a .. ":" .. b end return b .. ":" .. a end
for _, id in ipairs(ids) do
	local node = tree.nodes[id]
	for _, connection in pairs(node.connections or { }) do
		local other = tree.nodes[connection.id]
		if other and kept[connection.id] and connection.id ~= id then
			local orbit = connection.orbit or 0
			local radius = orbit ~= 0 and tree.orbitRadii[math.abs(orbit) + 1]
			if radius then
				local r = radius * tree.scaleImage
				local dx, dy = other.x - node.x, other.y - node.y
				local dist = math.sqrt(dx * dx + dy * dy)
				if dist > 0 and dist < r * 2 then
					local perp = math.sqrt(r * r - dist * dist / 4) * (orbit > 0 and 1 or -1)
					arcs[arcKey(id, connection.id)] = { node.x + dx / 2 + perp * (dy / dist), node.y + dy / 2 - perp * (dx / dist) }
				end
			elseif orbit == 0 and node.g == other.g and node.o == other.o and node.o > 0 then
				arcs[arcKey(id, connection.id)] = { node.group.x * tree.scaleImage, node.group.y * tree.scaleImage }
			end
		end
	end
end

for _, id in ipairs(ids) do
	local node = tree.nodes[id]
	local size = node.targetSize or { }
	nodes[#nodes + 1] = {
		id = id,
		x = math.floor(node.x + 0.5),
		y = math.floor(node.y + 0.5),
		k = kinds[node.type] or (node.isAttribute and "attribute") or "normal",
		n = node.dn or "",
		s = node.sd or { },
		a = node.ascendancyName,
		-- Art, drawn the way PoB's PassiveTreeView does: the icon at half-size w, then the frame
		-- set f (an index into frames) at half-size r, which is also the passive's hit radius.
		-- tools/pipeline/extract-tree-art.py turns the named assets into texture atlases.
		i = node.type ~= "Socket" and node.type ~= "ClassStart" and node.icon or nil,
		w = size.width and math.floor(size.width + 0.5) or nil,
		r = node.size and math.floor(node.size + 0.5) or nil,
		f = frameSet(node.overlay),
	}
	for _, otherId in ipairs(node.linkedId or { }) do
		if kept[otherId] and id < otherId then
			local arc = arcs[arcKey(id, otherId)]
			links[#links + 1] = arc and { id, otherId, math.floor(arc[1] + 0.5), math.floor(arc[2] + 0.5) } or { id, otherId }
		end
	end
end
return json.encode({ version = build.spec.treeVersion, nodes = nodes, links = links, frames = frames })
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
const json = JSON.stringify({ version: tree.version, bounds, nodes: tree.nodes, links: tree.links, frames: tree.frames });
writeFileSync(join(out, `tree-${tree.version}.json`), json);
writeFileSync(join(out, "tree-latest.json"), json);
console.log(
  `tree ${tree.version}: ${tree.nodes.length} nodes (${tree.nodes.length - main.length} ascendancy), ${tree.links.length} links, ${(json.length / 1e6).toFixed(1)} MB`,
);
