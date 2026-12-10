// The passive tree from Path of Building for PoE2 (github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2,
// MIT licence): node names, kinds, stats and links, so the Build tab can name a guide's passives.
// PoB codes store a tree as node ids; this turns them back into "Zealot's Oath".
//
//   node tools/data/build-tree.mjs        (pnpm data runs it after build-data.mjs)
//
// Output: public/data/tree.json
//   { version, nodes: { "<id>": [name, kind, ascendancy, stats, links] } }
//   kind: k keystone · n notable · s small · a attribute · j jewel socket · c class start · x ascendancy start
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO = "PathOfBuildingCommunity/PathOfBuilding-PoE2";
const HEADERS = { "User-Agent": "Exile Companion data build (https://poe2.ritzcar.dev)" };

async function get(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

// The newest tree version folder, e.g. 0_5.
const dirs = await get(`https://api.github.com/repos/${REPO}/contents/src/TreeData?ref=dev`);
const versions = dirs
  .filter((d) => d.type === "dir" && /^\d+_\d+$/.test(d.name))
  .map((d) => d.name)
  .sort((a, b) => a.split("_").map(Number).reduce((x, n, i) => x || n - b.split("_").map(Number)[i], 0));
const version = versions.at(-1);
const tree = await get(`https://raw.githubusercontent.com/${REPO}/dev/src/TreeData/${version}/tree.json`);

const kindOf = (n) =>
  n.isKeystone ? "k" : n.isNotable ? "n" : n.isJewelSocket ? "j" : n.classStartIndex !== undefined ? "c" : n.isAscendancyStart ? "x" : n.isAttribute ? "a" : "s";

const nodes = {};
const links = new Map();
const link = (a, b) => {
  if (!links.has(a)) links.set(a, new Set());
  links.get(a).add(b);
};
for (const [id, n] of Object.entries(tree.nodes)) {
  if (!n.name && n.classStartIndex === undefined) continue;
  for (const c of n.connections ?? []) {
    link(Number(id), c.id);
    link(c.id, Number(id));
  }
}
for (const [id, n] of Object.entries(tree.nodes)) {
  if (!n.name && n.classStartIndex === undefined) continue;
  nodes[id] = [n.name ?? "Start", kindOf(n), n.ascendancyName ?? "", n.stats ?? [], [...(links.get(Number(id)) ?? [])].filter((x) => tree.nodes[x])];
}

writeFileSync(
  join(ROOT, "public", "data", "tree.json"),
  JSON.stringify({ source: `https://github.com/${REPO}`, licence: "MIT", version, built: new Date().toISOString().slice(0, 10), nodes }),
);
const count = (k) => Object.values(nodes).filter((n) => n[1] === k).length;
console.log(`tree ${version}: ${Object.keys(nodes).length} nodes (${count("k")} keystones, ${count("n")} notables)`);
