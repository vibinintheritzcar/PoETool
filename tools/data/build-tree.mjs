// The passive tree from Path of Building for PoE2 (github.com/PathOfBuildingCommunity/PathOfBuilding-PoE2,
// MIT licence): node names, kinds, stats and links, so the Build tab can name a guide's passives.
// PoB codes store a tree as node ids; this turns them back into "Zealot's Oath".
//
//   node tools/data/build-tree.mjs        (pnpm data runs it after build-data.mjs)
//
// Output: public/data/tree.json
//   { version, nodes: { "<id>": [name, kind, ascendancy, stats, links, x, y, extra?] }, edges, classes }
//   kind: k keystone · n notable · s small · a attribute · j jewel socket · c class start ·
//         x ascendancy start · m mastery picture (not a passive: no links)
//   x, y: position on the tree (PoB units, the centre is 0,0). extra: { lock } for nodes only one
//   ascendancy can take (Oracle). edges: the main tree's lines, [a, b] straight or [a, b, cx, cy]
//   an arc (the short way round) about that centre. classes: class name -> start node id.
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

// The newest two tree version folders, e.g. 0_4 and 0_5 (for ascendancy patch diffs).
const dirs = await get(`https://api.github.com/repos/${REPO}/contents/src/TreeData?ref=dev`);
const versions = dirs
  .filter((d) => d.type === "dir" && /^\d+_\d+$/.test(d.name))
  .map((d) => d.name)
  .sort((a, b) => a.split("_").map(Number).reduce((x, n, i) => x || n - b.split("_").map(Number)[i], 0));
const version = versions.at(-1);
const prevVersion = versions.length >= 2 ? versions.at(-2) : undefined;
const tree = await get(`https://raw.githubusercontent.com/${REPO}/dev/src/TreeData/${version}/tree.json`);
const prevTree = prevVersion
  ? await get(`https://raw.githubusercontent.com/${REPO}/dev/src/TreeData/${prevVersion}/tree.json`).catch(() => undefined)
  : undefined;

const kindOf = (n) =>
  n.isKeystone ? "k" : n.isNotable ? "n" : n.isJewelSocket ? "j" : n.classesStart || n.classStartIndex !== undefined ? "c" : n.isAscendancyStart ? "x" : n.isOnlyImage ? "m" : n.isAttribute ? "a" : "s";

// Where a node sits. PoB's group numbers count from 1 into the groups array.
const groupOf = (n) => (Array.isArray(tree.groups) ? tree.groups[n.group - 1] : tree.groups?.[n.group]);
function treePos(n) {
  const g = groupOf(n);
  if (!g) return { x: 0, y: 0 };
  const r = tree.constants.orbitRadii[n.orbit] ?? 0;
  const angle = tree.constants.orbitAnglesByOrbit?.[n.orbit]?.[n.orbitIndex] ?? (2 * Math.PI * n.orbitIndex) / (tree.constants.skillsPerOrbit[n.orbit] || 1);
  return { x: g.x + r * Math.sin(angle), y: g.y - r * Math.cos(angle) };
}

const nodes = {};
const links = new Map();
const link = (a, b) => {
  if (!links.has(a)) links.set(a, new Set());
  links.get(a).add(b);
};
const isPicture = (n) => !!n?.isOnlyImage;
for (const [id, n] of Object.entries(tree.nodes)) {
  if (!n.name && n.classStartIndex === undefined) continue;
  for (const c of n.connections ?? []) {
    // Mastery pictures sit in a group's middle; nothing paths through them.
    if (isPicture(n) || isPicture(tree.nodes[c.id])) continue;
    link(Number(id), c.id);
    link(c.id, Number(id));
  }
}
const pos = new Map();
const classes = {};
for (const [id, n] of Object.entries(tree.nodes)) {
  if (!n.name && n.classStartIndex === undefined) continue;
  const p = treePos(n);
  pos.set(Number(id), p);
  const lock = n.unlockConstraint?.ascendancy;
  nodes[id] = [
    n.name ?? "Start",
    kindOf(n),
    n.ascendancyName ?? "",
    n.stats ?? [],
    [...(links.get(Number(id)) ?? [])].filter((x) => tree.nodes[x]),
    Math.round(p.x),
    Math.round(p.y),
    ...(lock ? [{ lock }] : []),
  ];
  for (const c of n.classesStart ?? []) classes[c] = Number(id);
}

// The main tree's lines. A connection with an orbit is an arc of that orbit's radius (its sign
// picks the side); two nodes on the same ring of one group follow the ring.
const edges = [];
const seenEdge = new Set();
const r1 = (v) => Math.round(v);
for (const [id, n] of Object.entries(tree.nodes)) {
  if (!nodes[id] || n.ascendancyName || isPicture(n)) continue;
  for (const c of n.connections ?? []) {
    const m = tree.nodes[c.id];
    if (!m || !nodes[c.id] || m.ascendancyName || isPicture(m)) continue;
    const key = Math.min(Number(id), c.id) + "-" + Math.max(Number(id), c.id);
    if (seenEdge.has(key)) continue;
    seenEdge.add(key);
    const a = pos.get(Number(id));
    const b = pos.get(c.id);
    const r = tree.constants.orbitRadii[Math.abs(c.orbit ?? 0)];
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dist = Math.hypot(dx, dy);
    if (c.orbit && r && dist > 0 && dist < 2 * r) {
      const h = Math.sqrt(r * r - (dist * dist) / 4) * Math.sign(c.orbit);
      edges.push([Number(id), c.id, r1(a.x + dx / 2 + (h * dy) / dist), r1(a.y + dy / 2 - (h * dx) / dist)]);
    } else if (!c.orbit && n.group === m.group && n.orbit === m.orbit && n.orbit > 0) {
      const g = groupOf(n);
      edges.push([Number(id), c.id, r1(g.x), r1(g.y)]);
    } else {
      edges.push([Number(id), c.id]);
    }
  }
}

const built = new Date().toISOString().slice(0, 10);
writeFileSync(
  join(ROOT, "public", "data", "tree.json"),
  JSON.stringify({ source: `https://github.com/${REPO}`, licence: "MIT", version, built, nodes, edges, classes }),
);
const count = (k) => Object.values(nodes).filter((n) => n[1] === k).length;
console.log(`tree ${version}: ${Object.keys(nodes).length} nodes (${count("k")} keystones, ${count("n")} notables)`);

// Build public/data/ascendancies.json: every ascendancy's branching layout + diff from prevVersion.
function nodePos(t, n) {
  const g = t.groups?.[n.group];
  if (!g) return { x: 0, y: 0 };
  const r = t.constants?.orbitRadii?.[n.orbit] ?? 0;
  const angles = t.constants?.orbitAnglesByOrbit?.[n.orbit];
  const angle = angles?.[n.orbitIndex] ?? (2 * Math.PI * (n.orbitIndex ?? 0)) / (t.constants?.skillsPerOrbit?.[n.orbit] || 1);
  return { x: g.x + r * Math.sin(angle), y: g.y - r * Math.cos(angle) };
}

const normStats = (s) => (s ?? []).map((x) => x.replace(/\s+/g, " ").trim());
const statsEqual = (a, b) => {
  if (a.length !== b.length) return false;
  const sa = [...a].sort();
  const sb = [...b].sort();
  return sa.every((x, i) => x === sb[i]);
};
const iconWebp = (icon) => (typeof icon === "string" && /^Art\/2DArt\/.+\.(dds|png|webp)$/i.test(icon) ? icon.replace(/\.(dds|png)$/i, ".webp") : undefined);

// Deterministic 360° radial tree layout rooted at the ascendancy start node so every tree fans
// out evenly without PoB group-coordinate outliers squashing nodes together.
function layoutRadial(entries, linkMap, idSet) {
  const start = entries.find((e) => e.raw.isAscendancyStart) ?? entries[0];
  const children = new Map(entries.map((e) => [e.id, []]));
  const depth = new Map([[start.id, 0]]);
  const queue = [start.id];
  while (queue.length) {
    const cur = queue.shift();
    const d = depth.get(cur);
    for (const nb of linkMap.get(cur) ?? []) {
      if (!idSet.has(nb) || depth.has(nb)) continue;
      depth.set(nb, d + 1);
      children.get(cur).push(nb);
      queue.push(nb);
    }
  }
  // Attach any disconnected nodes directly to start so nothing is ever lost.
  for (const e of entries) {
    if (!depth.has(e.id)) {
      depth.set(e.id, 1);
      children.get(start.id).push(e.id);
    }
  }
  // Stable ordering of children by original PoB angle so branches stay in a natural visual order.
  const startPos = start.pos;
  const entryMap = new Map(entries.map((e) => [e.id, e]));
  const angleOf = (id) => {
    const p = entryMap.get(id).pos;
    return Math.atan2(p.y - startPos.y, p.x - startPos.x);
  };
  for (const kids of children.values()) kids.sort((a, b) => angleOf(a) - angleOf(b));

  const leaves = new Map();
  const countLeaves = (id) => {
    const kids = children.get(id);
    if (!kids.length) {
      leaves.set(id, 1);
      return 1;
    }
    const sum = kids.reduce((acc, k) => acc + countLeaves(k), 0);
    leaves.set(id, sum);
    return sum;
  };
  countLeaves(start.id);

  const maxDepth = Math.max(1, ...depth.values());
  const maxR = 375;
  const posOut = new Map();
  posOut.set(start.id, { x: 500, y: 500 });

  const place = (id, a0, a1) => {
    const kids = children.get(id);
    if (!kids.length) return;
    const total = kids.reduce((acc, k) => acc + leaves.get(k), 0);
    let cur = a0;
    for (const k of kids) {
      const span = ((a1 - a0) * leaves.get(k)) / total;
      const mid = cur + span / 2;
      const d = depth.get(k);
      const r = (d / maxDepth) * maxR;
      posOut.set(k, {
        x: Math.round(500 + r * Math.cos(mid)),
        y: Math.round(500 + r * Math.sin(mid)),
      });
      place(k, cur, cur + span);
      cur += span;
    }
  };
  place(start.id, -Math.PI / 2, (3 * Math.PI) / 2);
  return posOut;
}

// Map ascendancy name -> base class name from tree.classes.
const classByAsc = new Map();
for (const cls of tree.classes ?? []) {
  for (const asc of cls.ascendancies ?? []) classByAsc.set(asc.name, cls.name);
}

// Index previous version's ascendancy nodes by ascendancyName for diffing.
const prevByAsc = new Map();
if (prevTree) {
  for (const [id, n] of Object.entries(prevTree.nodes)) {
    if (!n.ascendancyName || !n.name) continue;
    if (!prevByAsc.has(n.ascendancyName)) prevByAsc.set(n.ascendancyName, new Map());
    prevByAsc.get(n.ascendancyName).set(Number(id), {
      id: Number(id),
      name: n.name,
      kind: n.isAscendancyStart ? "x" : n.isNotable ? "n" : "s",
      stats: normStats(n.stats),
    });
  }
}

const byAsc = new Map();
for (const [id, n] of Object.entries(tree.nodes)) {
  if (!n.ascendancyName || !n.name) continue;
  if (!byAsc.has(n.ascendancyName)) byAsc.set(n.ascendancyName, []);
  byAsc.get(n.ascendancyName).push({ id: Number(id), raw: n, pos: nodePos(tree, n) });
}

const ascendancies = [];
for (const [ascName, entries] of [...byAsc.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
  const idSet = new Set(entries.map((e) => e.id));
  const radialPos = layoutRadial(entries, links, idSet);

  const prevMap = prevByAsc.get(ascName);
  const isNew = prevTree ? !prevMap : false;
  const matchedPrevIds = new Set();

  const ascNodes = entries.map(({ id, raw }) => {
    const kind = raw.isAscendancyStart ? "x" : raw.isNotable ? "n" : "s";
    const stats = normStats(raw.stats);
    const nodeLinks = [...(links.get(id) ?? [])].filter((to) => idSet.has(to));
    let change;
    let prevStats;
    if (prevTree && !isNew && kind !== "x") {
      let prev = prevMap.get(id);
      // Fallback match by exact notable name if PoB reassigned the node id.
      if (!prev && kind === "n") {
        prev = [...prevMap.values()].find((p) => p.kind === "n" && p.name === raw.name && !matchedPrevIds.has(p.id));
      }
      if (!prev) {
        change = "new";
      } else {
        matchedPrevIds.add(prev.id);
        if (!statsEqual(stats, prev.stats)) {
          change = "reworked";
          prevStats = prev.stats;
        }
      }
    }
    const p = radialPos.get(id) ?? { x: 500, y: 500 };
    return {
      id,
      name: raw.name,
      kind,
      x: p.x,
      y: p.y,
      ...(iconWebp(raw.icon) ? { icon: iconWebp(raw.icon) } : {}),
      stats,
      links: nodeLinks,
      ...(change ? { change } : {}),
      ...(prevStats ? { prevStats } : {}),
    };
  });

  // Collect removed notables from prevVersion so players see what was cut.
  const removed = [];
  if (prevMap) {
    const curNames = new Set(ascNodes.filter((n) => n.kind === "n").map((n) => n.name));
    for (const p of prevMap.values()) {
      if (p.kind === "n" && !matchedPrevIds.has(p.id) && !curNames.has(p.name)) {
        removed.push({ name: p.name, kind: "n", stats: p.stats });
      }
    }
  }

  const changedNotables =
    ascNodes.filter((n) => n.kind === "n" && n.change).length + removed.length;

  ascendancies.push({
    name: ascName,
    className: classByAsc.get(ascName) ?? "Other",
    ...(isNew ? { isNew: true } : {}),
    changedNotables,
    nodes: ascNodes,
    ...(removed.length ? { removed } : {}),
  });
}

writeFileSync(
  join(ROOT, "public", "data", "ascendancies.json"),
  JSON.stringify({
    source: `https://github.com/${REPO}`,
    licence: "MIT",
    version,
    ...(prevVersion && prevTree ? { prevVersion } : {}),
    built,
    ascendancies,
  }),
);
const changedAscs = ascendancies.filter((a) => a.isNew || a.changedNotables > 0).length;
console.log(
  `ascendancies ${version} (vs ${prevVersion ?? "none"}): ${ascendancies.length} trees (${changedAscs} new or reworked)`,
);
