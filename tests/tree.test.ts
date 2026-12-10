import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { AscendancyData } from "../src/ascendancies/data.ts";
import type { Build } from "../src/build/pob.ts";
import { describeTree } from "../src/tree/describe.ts";
import {
  allocate,
  buildGraph,
  CLASSES,
  classStart,
  compareSets,
  diffStats,
  formatStat,
  pathTo,
  pointsUsed,
  refund,
  refundSet,
  searchNodes,
  sumStats,
  totalPoints,
  type TreeData,
} from "../src/tree/graph.ts";
import { draftsFromBuild } from "../src/tree/import.ts";
import {
  activeLoadout,
  addLoadout,
  compareLoadout,
  deleteLoadout,
  duplicateLoadout,
  patchLoadout,
  readTreeState,
  renameLoadout,
  selectLoadout,
  setCompare,
  uniqueName,
  writeTreeState,
  type TreeState,
} from "../src/tree/store.ts";

// A small tree:   10(Oracle) - 1(Witch start) - 2 - 3(notable) - 4 - 6(keystone) - 7(Warrior start) - 8
//                 11 - 10                            \- 5 (ignite)
const data: TreeData = {
  version: "test",
  nodes: {
    "1": ["Start", "c", "", [], [2, 10], 0, 0],
    "2": ["Small", "s", "", ["+5 to Intelligence"], [1, 3], 100, 0],
    "3": ["Fire Notable", "n", "", ["10% increased Fire Damage"], [2, 4, 5], 200, 0],
    "4": ["Small", "s", "", ["+5 to Intelligence"], [3, 6], 300, 0],
    "5": ["Ignite", "s", "", ["20% increased Ignite Magnitude"], [3], 200, 100],
    "6": ["Keystone", "k", "", ["Your hits can't be evaded"], [4, 7], 400, 0],
    "7": ["Start", "c", "", [], [6, 8], 500, 0],
    "8": ["Small", "s", "", [], [7], 600, 0],
    "10": ["Oracle Only", "s", "", ["5% increased Spell Damage"], [1, 11], -100, 0, { lock: "Oracle" }],
    "11": ["Beyond", "n", "", [], [10], -200, 0],
    "50": ["Asc Node", "n", "Infernalist", ["Big"], [51], 0, 0],
    "51": ["Infernalist", "x", "Infernalist", [], [50], 0, 0],
    "60": ["Lightning Mastery", "m", "", [], [], 0, 0],
  } as unknown as TreeData["nodes"],
  edges: [
    [1, 2],
    [2, 3],
    [3, 4],
    [3, 5, 150, 50],
    [4, 6],
    [6, 7],
    [7, 8],
    [1, 10],
    [10, 11],
  ],
  classes: { Witch: 1, Sorceress: 1, Warrior: 7 },
};
const g = buildGraph(data);
const witch = { start: 1 };
const sorted = (s: Iterable<number>) => [...s].sort((a, b) => a - b);

test("the graph keeps the main tree only", () => {
  assert.equal(g.nodes.has(50), false, "ascendancy nodes are drawn from ascendancies.json");
  assert.equal(g.nodes.has(60), false, "mastery pictures aren't passives");
  assert.equal(g.nodes.size, 10);
  assert.equal(classStart(g, "sorceress"), 1);
  assert.equal(classStart(g, "Druid"), undefined);
  assert.deepEqual(g.bounds, { minX: -200, minY: 0, maxX: 600, maxY: 100 });
});

test("clicking a far node takes the shortest path from what you have", () => {
  assert.deepEqual(pathTo(g, new Set(), witch, 3), [2, 3]);
  const a = allocate(g, new Set(), witch, 5);
  assert.deepEqual(sorted(a), [2, 3, 5]);
  // From there, the keystone only needs the two nodes beyond the notable.
  assert.deepEqual(pathTo(g, a, witch, 6), [4, 6]);
  assert.deepEqual(pathTo(g, a, witch, 3), [], "already taken");
  assert.equal(pointsUsed(g, allocate(g, a, witch, 6)), 5);
});

test("paths never run through another class's start or a locked node", () => {
  assert.equal(pathTo(g, new Set(), witch, 8), undefined, "node 8 is only reachable through the Warrior start");
  assert.equal(pathTo(g, new Set(), witch, 7), undefined);
  assert.equal(pathTo(g, new Set(), witch, 11), undefined, "the Oracle node blocks the way");
  assert.deepEqual(pathTo(g, new Set(), { start: 1, ascendancy: "Oracle" }, 11), [10, 11]);
  assert.deepEqual(sorted(allocate(g, new Set([2]), witch, 8)), [2], "unreachable leaves the tree alone");
});

test("refunding takes the node and whatever hung on it, never leaving orphans", () => {
  const full = new Set([2, 3, 4, 5, 6]);
  assert.deepEqual(sorted(refundSet(g, full, witch, 3)), [3, 4, 5, 6]);
  assert.deepEqual(sorted(refund(g, full, witch, 3)), [2]);
  assert.deepEqual(sorted(refund(g, full, witch, 6)), [2, 3, 4, 5], "a leaf goes alone");
  assert.deepEqual(refundSet(g, full, witch, 1), [], "the class start can't be refunded");
  assert.deepEqual(refundSet(g, full, witch, 8), [], "not taken");
});

test("refunds keep nodes that weren't joined to the start before (an import from another patch)", () => {
  const imported = new Set([2, 3, 8]);
  assert.deepEqual(sorted(refund(g, imported, witch, 3)), [2, 8]);
});

test("points: a level's worth plus quest points", () => {
  assert.equal(totalPoints(1), 24);
  assert.equal(totalPoints(52), 75);
  assert.equal(totalPoints(100, 0), 99);
  assert.equal(totalPoints(100, 99), 123, "quest points top out at 24");
  assert.equal(totalPoints(undefined, 10), 10);
});

test("search matches names and stats, every word", () => {
  assert.deepEqual(searchNodes(g, "ignite"), [5]);
  assert.deepEqual(sorted(searchNodes(g, "fire")), [3]);
  assert.deepEqual(sorted(searchNodes(g, "intelligence")), [2, 4]);
  assert.deepEqual(searchNodes(g, "fire ignite"), []);
  assert.deepEqual(searchNodes(g, "a"), [], "too short");
});

test("stats add up by template and print back", () => {
  const sums = sumStats(["+5 to Intelligence", "+5 to Intelligence", "10% increased Fire Damage", "Adds 2 to 4 Fire Damage", "Adds 1 to 3 Fire Damage"]);
  assert.deepEqual(sums.get("+# to Intelligence"), [10]);
  assert.deepEqual(sums.get("Adds # to # Fire Damage"), [3, 7]);
  assert.equal(formatStat("+# to Intelligence", [10]), "+10 to Intelligence");
  assert.equal(formatStat("+# to Intelligence", [-3]), "-3 to Intelligence");
  assert.equal(formatStat("#% increased Fire Damage", [12.5]), "12.5% increased Fire Damage");
  const d = diffStats(["10% increased Fire Damage", "Keystone thing"], ["30% increased Fire Damage"]);
  assert.equal(d[0].template, "#% increased Fire Damage");
  assert.deepEqual([d[0].a, d[0].b], [[10], [30]]);
  assert.ok(d.some((x) => x.template === "Keystone thing"), "a stat only one side has counts");
  assert.deepEqual(diffStats(["+5 to Intelligence"], ["+5 to Intelligence"]), []);
});

test("compare splits only-A, only-B and both, and names the notables", () => {
  const c = compareSets(g, [2, 3, 5], [2, 3, 4, 6, 999]);
  assert.deepEqual(sorted(c.onlyA), [5]);
  assert.deepEqual(sorted(c.onlyB), [4, 6]);
  assert.deepEqual(sorted(c.both), [2, 3]);
  assert.deepEqual(c.notablesB.map((n) => n.name), ["Keystone"]);
  assert.deepEqual(c.notablesA, []);
  assert.ok(c.stats.some((s) => s.template === "+# to Intelligence" && s.a.length === 0 && s.b[0] === 5));
});

// ---- Loadout storage ----

function memoryStorage(initial?: unknown) {
  const map = new Map<string, string>();
  if (initial !== undefined) map.set("ec.tree", typeof initial === "string" ? initial : JSON.stringify(initial));
  return { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v), map };
}

test("loadouts: create, rename, duplicate, delete, compare", () => {
  let s: TreeState = readTreeState(memoryStorage());
  assert.deepEqual(s, { loadouts: [], activeId: undefined, compareId: undefined, questPoints: 24 });
  s = addLoadout(s, { name: "Leveling", className: "Witch", nodes: [2, 3, 3] });
  const first = activeLoadout(s)!;
  assert.equal(first.name, "Leveling");
  assert.deepEqual(first.nodes, [2, 3], "duplicates dropped");
  s = addLoadout(s, { name: "Leveling" });
  assert.equal(activeLoadout(s)!.name, "Leveling 2", "names stay unique");
  s = renameLoadout(s, activeLoadout(s)!.id, "  Endgame  ");
  assert.equal(activeLoadout(s)!.name, "Endgame");
  assert.equal(uniqueName(s, "endgame"), "endgame 2");
  s = duplicateLoadout(s, first.id);
  assert.deepEqual(s.loadouts.map((l) => l.name), ["Leveling", "Leveling copy", "Endgame"]);
  assert.equal(activeLoadout(s)!.name, "Leveling copy");
  assert.deepEqual(activeLoadout(s)!.nodes, [2, 3]);
  s = patchLoadout(s, activeLoadout(s)!.id, { nodes: [2] });
  assert.deepEqual(s.loadouts[0].nodes, [2, 3], "a copy doesn't share nodes with its original");

  s = setCompare(s, first.id);
  assert.equal(compareLoadout(s)!.id, first.id);
  assert.equal(setCompare(s, s.activeId).compareId, undefined, "can't compare with itself");
  // Selecting the compared loadout clears the comparison.
  assert.equal(selectLoadout(s, first.id).compareId, undefined);

  const copyId = s.activeId!;
  s = deleteLoadout(s, copyId);
  assert.deepEqual(s.loadouts.map((l) => l.name), ["Leveling", "Endgame"]);
  assert.equal(activeLoadout(s)!.name, "Endgame", "the next one becomes active");
  s = deleteLoadout(s, first.id);
  assert.equal(s.compareId, undefined, "deleting the compared loadout clears the comparison");
  s = deleteLoadout(s, s.activeId!);
  assert.deepEqual(s.loadouts, []);
  assert.equal(s.activeId, undefined);
});

test("loadouts round-trip through storage, and junk is dropped", () => {
  const store = memoryStorage();
  let s = addLoadout(readTreeState(store), { name: "A", className: "Monk", ascendancy: "Invoker", nodes: [5, 6], ascNodes: [9] });
  s = addLoadout(s, { name: "B" });
  s = setCompare(s, s.loadouts[0].id);
  writeTreeState(s, store);
  assert.deepEqual(readTreeState(store), s);

  assert.deepEqual(readTreeState(memoryStorage("not json")).loadouts, []);
  const junk = readTreeState(
    memoryStorage({ loadouts: [null, { id: "x", name: "", nodes: ["3", -1, "a", 4.5, 7] }, { id: "x", name: "dupe" }], activeId: "gone", compareId: "x", questPoints: 99 }),
  );
  assert.equal(junk.loadouts.length, 1);
  assert.deepEqual(junk.loadouts[0].nodes, [3, 7]);
  assert.equal(junk.loadouts[0].name, "Loadout");
  assert.equal(junk.activeId, "x", "a missing active id falls back to the first");
  assert.equal(junk.compareId, undefined, "can't compare with the active one");
  assert.equal(junk.questPoints, 24);
});

test("a PoB build imports as one loadout per stage, ascendancy split off", () => {
  const build = {
    className: "Witch",
    ascendancy: "Infernalist",
    stages: [
      { title: "Act 1", nodes: [1, 2, 3, 51, 50, 12345], skills: [], gear: [] },
      { title: "Endgame", nodes: [2, 3, 4, 6], skills: [], gear: [] },
    ],
    activeStage: 0,
    notes: "",
  } as unknown as Build;
  const drafts = draftsFromBuild(build, data.nodes, "Infernalist Fireball", "https://pobb.in/abc");
  assert.equal(drafts.length, 2);
  assert.equal(drafts[0].name, "Infernalist Fireball · Act 1");
  assert.deepEqual(drafts[0].nodes, [2, 3], "class start dropped");
  assert.deepEqual(drafts[0].ascNodes, [50], "ascendancy start dropped");
  assert.equal(drafts[0].dropped, 1, "an id from another patch is counted");
  assert.equal(drafts[1].source, "https://pobb.in/abc");
});

test("the chat's tree description names what's taken and the comparison", () => {
  let s = addLoadout(readTreeState(memoryStorage()), { name: "Mine", className: "Witch", nodes: [2, 3, 4, 6] });
  s = addLoadout(s, { name: "Guide", className: "Witch", nodes: [2, 3, 5] });
  s = selectLoadout(s, s.loadouts[0].id);
  const text = describeTree(g, [], s, 10, "guide");
  assert.match(text, /Active loadout "Mine": Witch\. 4 of 33 passive points at level 10/);
  assert.match(text, /Keystones: Keystone/);
  assert.match(text, /\+10 to Intelligence/);
  assert.match(text, /Notables only in "Mine": Keystone\. Only in "Guide": none/);
  assert.match(describeTree(g, [], s, 10, "nope"), /No other loadout called "nope"/);
});

// ---- The real tree ----

test("the real tree: positions, lines and every class's start", () => {
  const real = buildGraph(JSON.parse(readFileSync("public/data/tree.json", "utf8")) as TreeData);
  assert.ok(real.nodes.size > 3000, `${real.nodes.size} nodes`);
  assert.ok(real.edges.length > 3000);
  for (const e of real.edges) assert.ok(real.nodes.has(e[0]) && real.nodes.has(e[1]));
  for (const c of CLASSES) assert.ok(classStart(real, c) !== undefined, `${c} has a start`);
  // Every class can reach some keystone.
  const keystones = [...real.nodes.values()].filter((n) => n.kind === "k");
  for (const c of CLASSES) {
    const ctx = { start: classStart(real, c)! };
    assert.ok(keystones.some((k) => pathTo(real, new Set(), ctx, k.id)), `${c} reaches a keystone`);
  }
  const asc = JSON.parse(readFileSync("public/data/ascendancies.json", "utf8")) as AscendancyData;
  assert.ok(asc.ascendancies.every((a) => CLASSES.includes(a.className)), "every ascendancy belongs to a playable class");
});

test("the real tree art covers every passive", () => {
  const real = buildGraph(JSON.parse(readFileSync("public/data/tree.json", "utf8")) as TreeData);
  const art = JSON.parse(readFileSync("public/data/tree-art/art.json", "utf8")) as { icons: Record<string, number>; frames: Record<string, number[]>; overlay: Record<string, string[]> };
  const missing = [...real.nodes.values()].filter((n) => n.kind !== "c" && art.icons[n.id] === undefined);
  assert.deepEqual(missing.map((n) => n.name), [], "every passive has an icon");
  for (const name of ["PSSkillFrame", "PSSkillFrameActive", "NotableFrameUnallocated", "KeystoneFrameAllocated", "JewelFrameCanAllocate", "PSStartNodeBackgroundInactive"]) {
    assert.ok(art.frames[name], `frame ${name}`);
  }
  for (const frames of Object.values(art.overlay)) for (const f of frames) assert.ok(art.frames[f], `ascendancy frame ${f}`);
});
