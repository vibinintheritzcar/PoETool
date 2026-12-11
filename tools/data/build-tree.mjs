// The passive tree from Grinding Gear Games' official export (github.com/grindinggear/poe2-skilltree-export):
// node names, kinds, stats, links and positions, for the Build and Tree tabs and the chat.
// PoB codes store a tree as node ids (GGG's skill ids); this turns them back into "Zealot's Oath".
//
//   node tools/data/build-tree.mjs        (pnpm data runs it after build-data.mjs)
//
// It reads the newest release and the one before a new major or minor version (for the
// Ascendancies tab's patch diffs), e.g. 1.0.0 against 0.5.5.
//
// Output: public/data/tree.json
//   { version, nodes: { "<id>": [name, kind, ascendancy, stats, links, x, y, extra?] }, edges, classes }
//   kind: k keystone · n notable · s small · a attribute · j jewel socket · c class start ·
//         x ascendancy start · m mastery picture (not a passive: no links)
//   x, y: position on the tree (the export's units, the centre is 0,0). extra: { lock } for nodes
//   only one ascendancy can take (Oracle). edges: the main tree's lines, [a, b] straight or
//   [a, b, cx, cy] an arc (the short way round) about that centre. classes: class name -> start node id.
import { writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..", "..");
const REPO = "grindinggear/poe2-skilltree-export";
const SOURCE = `https://github.com/${REPO}`;
const HEADERS = {
  "User-Agent": "Exile Companion data build (https://poe2.ritzcar.dev)",
  // In CI the workflow's token lifts GitHub's 60-requests-an-hour limit for anonymous calls.
  ...(process.env.GITHUB_TOKEN ? { Authorization: `Bearer ${process.env.GITHUB_TOKEN}` } : {}),
};

async function get(url) {
  const res = await fetch(url, { headers: HEADERS });
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return res.json();
}

// Releases are tagged 0.4.0, 0.5.2, 0.5.5, 1.0.0 ... Our version names are major_minor ("1_0").
const tags = (await get(`https://api.github.com/repos/${REPO}/releases?per_page=50`))
  .filter((r) => !r.draft && !r.prerelease && /^\d+\.\d+(\.\d+)?$/.test(r.tag_name))
  .map((r) => r.tag_name)
  .sort((a, b) => a.split(".").map(Number).reduce((x, n, i) => x || n - (b.split(".").map(Number)[i] ?? 0), 0));
const short = (tag) => tag.split(".").slice(0, 2).join("_");
const tag = tags.at(-1);
const version = short(tag);
const prevTag = tags.filter((t) => short(t) !== version).at(-1);
const prevVersion = prevTag ? short(prevTag) : undefined;
const exportUrl = (t) => `https://raw.githubusercontent.com/${REPO}/${t}/data.json`;
const raw = await get(exportUrl(tag));
const rawPrev = prevTag ? await get(exportUrl(prevTag)).catch(() => undefined) : undefined;

// The export's text carries the game's markup: "[Flask|Flask] Charges", "[Tailwind]",
// "<underline>{Time Snap}". Some nodes put two stat lines in one string.
const plain = (s) =>
  s
    .replace(/\[([^\]|]*)\|([^\]]*)\]/g, "$2")
    .replace(/\[([^\]|]*)\]/g, "$1")
    .replace(/<[a-z]+>\{([^}]*)\}/gi, "$1");
const statLines = (stats) => (stats ?? []).flatMap((x) => x.split("\n")).map(plain).filter(Boolean);

/** The export in the shape the rest of this script reads: PoB's field names, ascendancy names. */
function normalise(t) {
  const ascName = new Map();
  const classes = [];
  for (const c of t.classes ?? []) {
    const ascendancies = [];
    for (const a of c.ascendancies ?? []) {
      // Unreleased slots have no name.
      if (a.name) {
        ascName.set(a.id, a.name);
        ascendancies.push({ name: a.name });
      }
    }
    classes.push({ name: c.name, ascendancies });
  }
  // Curved lines carry their circle's centre: on the node in 1.0 ("connections"), in a global
  // "edges" list before (0.5).
  const arcs = new Map();
  const pair = (x, y) => `${x}-${y}`;
  for (const e of t.edges ?? []) if (e.orbit) arcs.set(pair(e.from, e.to), e);
  for (const [id, n] of Object.entries(t.nodes)) for (const c of n.connections ?? []) if (c.orbit) arcs.set(pair(id, c.to), c);
  // Choices that open other passives: Master at Arms' "Lessons in War" picks one of three skills,
  // and four notables each need one of them ("unlockConstraint.nodes" names the skill's id, which
  // isn't a node of its own). Only choices something depends on are kept.
  const needed = new Set();
  for (const n of Object.values(t.nodes)) if (n.ascendancyId) for (const x of n.unlockConstraint?.nodes ?? []) if (!t.nodes[x]) needed.add(Number(x));
  const nodes = {};
  for (const [id, n] of Object.entries(t.nodes)) {
    if (!n.name && n.classStartIndex === undefined) continue;
    const ascendancyName = n.ascendancyId ? ascName.get(n.ascendancyId) : undefined;
    // A node of an unreleased ascendancy.
    if (n.ascendancyId && !ascendancyName) continue;
    const lock = n.unlockConstraint?.ascendancy ? ascName.get(n.unlockConstraint.ascendancy) : undefined;
    nodes[id] = {
      name: n.classStartIndex !== undefined ? "Start" : plain(n.name),
      stats: statLines(n.stats),
      icon: n.icon,
      x: n.x,
      y: n.y,
      group: n.group,
      orbit: n.orbit,
      ascendancyName,
      isKeystone: n.isKeystone,
      isNotable: n.isNotable,
      isJewelSocket: n.isJewelSocket,
      isAscendancyStart: n.isAscendancyStart,
      isOnlyImage: n.isMastery,
      isAttribute: n.isGenericAttribute,
      isMultipleChoiceOption: n.isMultipleChoiceOption,
      classesStart: (Array.isArray(n.classStartIndex) ? n.classStartIndex : n.classStartIndex === undefined ? [] : [n.classStartIndex])
        .map((i) => t.classes[i]?.name)
        .filter(Boolean),
      ...(lock ? { unlockConstraint: { ascendancy: lock } } : {}),
      ...(n.ascendancyId && n.unlockConstraint?.nodes?.some((x) => needed.has(Number(x))) ? { needs: n.unlockConstraint.nodes.map(Number) } : {}),
      ...(n.variantEffects?.some((v) => needed.has(Number(v.effect)))
        ? {
            variants: n.variantEffects.map((v) => ({
              id: Number(v.effect),
              name: plain(v.grantedSkill?.typeLine ?? v.grantedSkill?.baseType ?? String(v.stats?.[0] ?? v.effect).replace(/^Grants Skill:\s*/i, "")),
            })),
          }
        : {}),
      // The export lists each line once, from the node it leaves ("out"); curved ones carry their
      // circle's centre.
      connections: (n.out ?? []).map((to) => {
        const arc = arcs.get(pair(id, to)) ?? arcs.get(pair(to, id));
        return { id: Number(to), ...(arc ? { cx: arc.orbitX, cy: arc.orbitY } : {}) };
      }),
    };
  }
  return { classes, nodes, groups: t.groups ?? {} };
}

const tree = normalise(raw);
const prevTree = rawPrev ? normalise(rawPrev) : undefined;

const kindOf = (n) =>
  n.isKeystone ? "k" : n.isNotable ? "n" : n.isJewelSocket ? "j" : n.classesStart.length ? "c" : n.isAscendancyStart ? "x" : n.isOnlyImage ? "m" : n.isAttribute ? "a" : "s";

/** tree.json for one patch: nodes, the main tree's lines, class starts (and links for the ascendancies). */
function buildTree(tree) {

  const nodes = {};
  const links = new Map();
  const link = (a, b) => {
    if (!links.has(a)) links.set(a, new Set());
    links.get(a).add(b);
  };
  const isPicture = (n) => !!n?.isOnlyImage;
  for (const [id, n] of Object.entries(tree.nodes)) {
    for (const c of n.connections) {
      // Mastery pictures sit in a group's middle; nothing paths through them.
      if (isPicture(n) || isPicture(tree.nodes[c.id]) || !tree.nodes[c.id]) continue;
      link(Number(id), c.id);
      link(c.id, Number(id));
    }
  }
  const pos = new Map();
  const classes = {};
  for (const [id, n] of Object.entries(tree.nodes)) {
    pos.set(Number(id), { x: n.x, y: n.y });
    const lock = n.unlockConstraint?.ascendancy;
    nodes[id] = [
      n.name,
      kindOf(n),
      n.ascendancyName ?? "",
      n.stats,
      [...(links.get(Number(id)) ?? [])],
      Math.round(n.x),
      Math.round(n.y),
      ...(lock ? [{ lock }] : []),
    ];
    for (const c of n.classesStart) classes[c] = Number(id);
  }

  // The main tree's lines: an arc about the centre the export gives, or along the ring when both ends
  // sit on the same ring of one group (as the game draws them), else straight.
  const edges = [];
  const seenEdge = new Set();
  const r1 = (v) => Math.round(v);
  for (const [id, n] of Object.entries(tree.nodes)) {
    if (n.ascendancyName || isPicture(n)) continue;
    for (const c of n.connections) {
      const m = tree.nodes[c.id];
      if (!m || m.ascendancyName || isPicture(m)) continue;
      const key = Math.min(Number(id), c.id) + "-" + Math.max(Number(id), c.id);
      if (seenEdge.has(key)) continue;
      seenEdge.add(key);
      const g = tree.groups[n.group];
      if (c.cx !== undefined) edges.push([Number(id), c.id, r1(c.cx), r1(c.cy)]);
      else if (g && n.group === m.group && n.orbit === m.orbit && n.orbit > 0) edges.push([Number(id), c.id, r1(g.x), r1(g.y)]);
      else edges.push([Number(id), c.id]);
    }
  }

  return { nodes, edges, classes, links };
}


// Build public/data/ascendancies.json: every ascendancy's branching layout + diff from prevVersion.
const nodePos = (_t, n) => ({ x: n.x, y: n.y });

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
/** Every ascendancy's layout, diffed against prevTree when there is one. */
function buildAscendancies(tree, links, prevTree) {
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
        ...(raw.needs ? { needs: raw.needs } : {}),
        ...(raw.variants ? { variants: raw.variants } : {}),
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

  return ascendancies;
}

/**
 * tree-ids.json: the game's own passive names (`projectiles18`) and ascendancy ids (`Mercenary1`)
 * for the newest tree, so the game's build planner files (`.build`, D20) can be read.
 */
function buildIds(tree) {
  const passives = {};
  for (const [skill, n] of Object.entries(tree.nodes ?? {})) if (n && typeof n.id === "string" && n.id) passives[n.id] = Number(skill);
  const ascendancies = {};
  for (const c of tree.classes ?? []) for (const a of c.ascendancies ?? []) if (a.id) ascendancies[a.id] = [c.name, a.name];
  return { passives, ascendancies };
}

const built = new Date().toISOString().slice(0, 10);
const count = (nodes, k) => Object.values(nodes).filter((n) => n[1] === k).length;
// The newest patch is tree.json; the one before stays as tree-<version>.json so players can switch
// back (the Tree tab's patch switch) while a new patch is announced but not yet live.
const outputs = [{ t: tree, tag, version, file: "tree.json", ascFile: "ascendancies.json", prev: prevTree }];
if (prevTree) outputs.push({ t: prevTree, tag: prevTag, version: prevVersion, file: `tree-${prevVersion}.json`, ascFile: `ascendancies-${prevVersion}.json` });
for (const o of outputs) {
  const { nodes, edges, classes, links } = buildTree(o.t);
  const others = outputs.filter((x) => x !== o).map((x) => x.version);
  writeFileSync(
    join(ROOT, "public", "data", o.file),
    JSON.stringify({ source: SOURCE, export: o.tag, version: o.version, versions: [version, ...(prevVersion ? [prevVersion] : [])], built, nodes, edges, classes }),
  );
  console.log(`${o.file} ${o.version} (${o.tag}): ${Object.keys(nodes).length} nodes (${count(nodes, "k")} keystones, ${count(nodes, "n")} notables)`);
  const ascendancies = buildAscendancies(o.t, links, o.prev);
  writeFileSync(
    join(ROOT, "public", "data", o.ascFile),
    JSON.stringify({
      source: SOURCE,
      export: o.tag,
      version: o.version,
      ...(o.prev ? { prevVersion, prevExport: prevTag } : {}),
      built,
      ascendancies,
    }),
  );
  const changedAscs = ascendancies.filter((a) => a.isNew || a.changedNotables > 0).length;
  console.log(`${o.ascFile} ${o.version}${o.prev ? ` (vs ${prevVersion})` : ""}: ${ascendancies.length} trees (${changedAscs} new or reworked)`);
}

{
  const ids = buildIds(raw);
  writeFileSync(join(ROOT, "public", "data", "tree-ids.json"), JSON.stringify({ source: SOURCE, export: tag, version, built, ...ids }));
  console.log(`tree-ids.json ${version}: ${Object.keys(ids.passives).length} passives, ${Object.keys(ids.ascendancies).length} ascendancies`);
}
