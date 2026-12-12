import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import type { AscendancyData } from "../src/ascendancies/data.ts";
import { parseBuild, type Build } from "../src/build/pob.ts";
import { describeTree } from "../src/tree/describe.ts";
import { exportLoadouts, importLoadouts } from "../src/tree/backup.ts";
import {
  allocate,
  allocateIn,
  buildGraph,
  CLASSES,
  classStart,
  compareSets,
  diffStats,
  formatStat,
  nodeStats,
  pathTo,
  pointSplit,
  pointsUsed,
  refund,
  refundSet,
  searchNodes,
  sumStats,
  totalPoints,
  type TreeData,
} from "../src/tree/graph.ts";
import { draftsFromBuild, listMissing, missingPassives } from "../src/tree/import.ts";
import { isJewel, jewelLines, parseJewel } from "../src/tree/jewels.ts";
import {
  activeLoadout,
  addLoadout,
  attrsOf,
  compareLoadout,
  compareLoadoutStats,
  deleteLoadout,
  duplicateLoadout,
  patchLoadout,
  readTreeState,
  renameLoadout,
  selectLoadout,
  setCompare,
  setsOf,
  toRecord,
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

test("weapon set passives: their own paths, kept apart, and keystones stay on the main tree", () => {
  const set1 = { start: 1, mode: 1 as const, sets: new Map() };
  const a = allocateIn(g, new Set(), set1, 5);
  assert.deepEqual(sorted(a.nodes), [2, 3, 5]);
  assert.deepEqual([...a.sets.values()], [1, 1, 1], "all three are weapon set I's");
  assert.deepEqual(pointSplit(g, a.nodes, a.sets), { main: 0, set1: 3, set2: 0, used: 3 });

  // Set II can't walk through set I's passives.
  assert.equal(pathTo(g, a.nodes, { start: 1, mode: 2, sets: a.sets }, 4), undefined);
  // The main tree can: taking a passive beyond them moves them to the main tree.
  const m = allocateIn(g, a.nodes, { start: 1, mode: 0, sets: a.sets }, 4);
  assert.deepEqual(sorted(m.nodes), [2, 3, 4, 5]);
  assert.deepEqual([...m.sets], [[5, 1]], "only the ignite node is still set I's");
  assert.deepEqual(pointSplit(g, m.nodes, m.sets), { main: 3, set1: 1, set2: 0, used: 4 });

  // A weapon set can't take a keystone.
  assert.equal(pathTo(g, m.nodes, { start: 1, mode: 1, sets: m.sets }, 6), undefined);
  assert.deepEqual(pathTo(g, m.nodes, { start: 1, mode: 0, sets: m.sets }, 6), [6]);

  // Both sets on the same main tree: the bigger one counts against the level's points.
  const both = allocateIn(g, new Set([2]), { start: 1, mode: 2, sets: new Map([]) }, 3);
  assert.deepEqual(pointSplit(g, [2, 3, 5], new Map([[3, 2], [5, 1]])), { main: 1, set1: 1, set2: 1, used: 2 });
  assert.deepEqual([...both.sets], [[3, 2]]);
});

test("weapon set refunds: what hangs on a refunded passive goes, in either set", () => {
  const sets = new Map<number, 1 | 2>([[5, 1]]);
  // Refunding the main-tree notable takes set I's passive that hung on it.
  assert.deepEqual(sorted(refundSet(g, new Set([2, 3, 5]), { start: 1, sets }, 3)), [3, 5]);
  // A set passive hanging on another set passive goes with it.
  const s2 = new Map<number, 1 | 2>([[3, 1], [5, 1]]);
  assert.deepEqual(sorted(refund(g, new Set([2, 3, 5]), { start: 1, sets: s2 }, 3)), [2]);
  // A main-tree passive can't hang on a weapon set's: it isn't joined, so a refund leaves it alone.
  assert.deepEqual(sorted(refund(g, new Set([2, 3, 4]), { start: 1, sets: new Map([[3, 1]]) }, 2)), [4]);
});

test("Attribute nodes give the attribute picked", () => {
  const ag = buildGraph({
    version: "t",
    nodes: { "1": ["Start", "c", "", [], [2], 0, 0], "2": ["Attribute", "a", "", ["+5 to any Attribute"], [1], 10, 0] } as unknown as TreeData["nodes"],
    edges: [[1, 2]],
    classes: { Witch: 1 },
  });
  assert.deepEqual(nodeStats(ag, 2), ["+5 to any Attribute"], "not picked yet");
  assert.deepEqual(nodeStats(ag, 2, new Map([[2, 2]])), ["+5 to Dexterity"]);
  const c = compareSets(ag, [2], [2], new Map([[2, 1]]), new Map([[2, 3]]));
  assert.deepEqual(
    c.stats.map((d) => d.template),
    ["+# to Intelligence", "+# to Strength"],
    "the same node picked differently is a difference",
  );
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

test("stat totals preserve the conditions and ratios on passive modifiers", () => {
  const totals = sumStats([
    "15% increased Damage if you've dealt a Critical Hit in the past 8 seconds",
    "25% increased Damage if you've dealt a Critical Hit in the past 8 seconds",
    "10% increased Damage if you've dealt a Critical Hit in the past 4 seconds",
    "4% increased Attack Damage per 75 Item Armour and Evasion on Equipped Shield",
    "2% increased Attack Damage per 75 Item Armour and Evasion on Equipped Shield",
    "6% increased Cast Speed per Spell Echoed Recently, up to 30%",
    "7% increased Cast Speed per Spell Echoed Recently, up to 30%",
  ]);
  assert.deepEqual(
    [...totals].map(([template, values]) => formatStat(template, values)),
    [
      "40% increased Damage if you've dealt a Critical Hit in the past 8 seconds",
      "10% increased Damage if you've dealt a Critical Hit in the past 4 seconds",
      "6% increased Attack Damage per 75 Item Armour and Evasion on Equipped Shield",
      "6% increased Cast Speed per Spell Echoed Recently, up to 30%",
      "7% increased Cast Speed per Spell Echoed Recently, up to 30%",
    ],
  );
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

test("weapon sets, attribute picks and jewels are saved per loadout", () => {
  const store = memoryStorage();
  let s = addLoadout(readTreeState(store), {
    name: "Sets",
    nodes: [2, 3, 5],
    sets: { "3": 1, "5": 2, "9": 1 },
    attrs: { "2": 3 },
    jewels: { "4": { text: "Rarity: Rare\nX\nRuby" } },
  });
  s = { ...s, mode: 2, attrPick: 1 };
  writeTreeState(s, store);
  const back = readTreeState(store);
  assert.deepEqual(back, s);
  assert.deepEqual([...setsOf(back.loadouts[0])], [[3, 1], [5, 2]], "a set mark on a node not taken is dropped");
  assert.deepEqual([...attrsOf(back.loadouts[0])], [[2, 3]]);
  assert.equal(back.mode, 2);

  // Refunding through patchLoadout drops the weapon set marks of nodes that went.
  const after = patchLoadout(back, back.loadouts[0].id, { nodes: [2, 3] });
  assert.deepEqual(after.loadouts[0].sets, { "3": 1 });
  assert.equal(patchLoadout(after, after.loadouts[0].id, { sets: undefined }).loadouts[0].sets, undefined);
  assert.deepEqual(toRecord(new Map([[7, 2]])), { "7": 2 });

  const junk = readTreeState(memoryStorage({ loadouts: [{ id: "j", nodes: [3], sets: { "3": 7, x: 1 }, attrs: { "3": 0 }, jewels: { "4": { text: 5 }, "-1": { text: "a" } } }], mode: 9, attrPick: "1" }));
  assert.equal(junk.loadouts[0].sets, undefined);
  assert.equal(junk.loadouts[0].attrs, undefined);
  assert.equal(junk.loadouts[0].jewels, undefined);
  assert.equal(junk.mode, undefined);
  assert.equal(junk.attrPick, undefined);
});

test("jewels: a pasted Ctrl+C jewel and a PoB one both read", () => {
  const pasted = parseJewel({ text: "Item Class: Jewels\nRarity: Rare\nGloom Spark\nRuby\n--------\nItem Level: 75\n--------\n+12% to Fire Resistance\n10% increased Fire Damage\n" });
  assert.ok(pasted && isJewel(pasted));
  assert.deepEqual(jewelLines(pasted), ["+12% to Fire Resistance", "10% increased Fire Damage"]);
  const pob = parseJewel({ text: "Rarity: MAGIC\nNimble Emerald of the Hunt\nItem Level: 80\nImplicits: 0\n8% increased Projectile Damage", pob: true });
  assert.ok(pob && isJewel(pob));
  assert.deepEqual(jewelLines(pob), ["8% increased Projectile Damage"]);
  assert.equal(parseJewel({ text: "nonsense" }), undefined);
});

test("a PoB build's weapon sets, attribute picks and socketed jewels import too", () => {
  const xml = `<PathOfBuilding2>
  <Build level="60" className="Witch"/>
  <Tree activeSpec="1">
    <Spec title="Main" treeVersion="0_5" nodes="1,2,3,4,5">
      <WeaponSet1 nodes="5"/>
      <WeaponSet2 nodes="4"/>
      <Overrides><AttributeOverride strNodes="" dexNodes="2" intNodes="3"/></Overrides>
      <Sockets><Socket nodeId="4" itemId="7"/><Socket nodeId="6" itemId="0"/></Sockets>
    </Spec>
  </Tree>
  <Items><Item id="7">
Rarity: RARE
Gloom Spark
Ruby
Implicits: 0
10% increased Fire Damage
  </Item></Items>
</PathOfBuilding2>`;
  const b = parseBuild(xml);
  assert.deepEqual(b.stages[0].weaponSets, { 5: 1, 4: 2 });
  assert.deepEqual(b.stages[0].attributes, { 2: 2, 3: 3 });
  assert.match(b.stages[0].jewels?.[4] ?? "", /Gloom Spark/);
  const [d] = draftsFromBuild(b, data.nodes, "Imported");
  assert.deepEqual(d.sets, { "4": 2, "5": 1 });
  assert.deepEqual(d.attrs, { "2": 2, "3": 3 });
  assert.equal(d.jewels?.["4"].pob, true);
  assert.deepEqual(jewelLines(parseJewel(d.jewels?.["4"])), ["10% increased Fire Damage"]);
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
  assert.deepEqual(drafts[0].droppedIds, [12345]);
});

test("passives a newer tree removed are named from the tree the build was made for", () => {
  const old = {
    ...data.nodes,
    12345: ["Iron Reflexes", "k", "", [], []],
    777: ["Quick Feet", "n", "", [], []],
    888: ["Start", "c", "", [], []],
  } as typeof data.nodes;
  const missing = missingPassives([2, 777, 888, 12345, 999], data.nodes, old);
  assert.deepEqual(
    missing.map((m) => m.name),
    ["Iron Reflexes", "Quick Feet", "Passive 999"],
    "keystones first, class starts left out, unknown ids still counted",
  );
  assert.equal(listMissing(missing), "Iron Reflexes, Quick Feet and Passive 999");
  assert.equal(listMissing(missing, 1), "Iron Reflexes and 2 more");
  assert.deepEqual(missingPassives([2, 3], data.nodes), []);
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

  s = patchLoadout(s, s.loadouts[0].id, { sets: { "6": 1, "4": 2 } });
  const withSets = describeTree(g, [], s, 10);
  assert.match(withSets, /Weapon set passives: set I 1\/24, set II 1\/24/);
  assert.match(withSets, /Weapon set II only: \+5 to Intelligence/);
});

test("loadouts with the same nodes show differences by weapon set in Compare and chat", () => {
  let state = addLoadout(readTreeState(memoryStorage()), { name: "Main", nodes: [2, 3, 5] });
  state = addLoadout(state, { name: "Swapped", nodes: [2, 3, 5], sets: { "3": 1, "5": 2 } });
  const [main, swapped] = state.loadouts;
  const groups = compareLoadoutStats(g, main, swapped);
  assert.deepEqual(
    groups.map(({ mode, stats }) => [mode, stats.map(({ template, a, b }) => [template, a, b])]),
    [
      [0, [["#% increased Ignite Magnitude", [20], []], ["#% increased Fire Damage", [10], []]]],
      [1, [["#% increased Fire Damage", [], [10]]]],
      [2, [["#% increased Ignite Magnitude", [], [20]]]],
    ],
  );
  const summary = describeTree(g, [], selectLoadout(state, main.id), 10, "Swapped");
  assert.match(summary, /3 shared/);
  assert.match(summary, /Weapon set I only passive stat differences .*Fire Damage: 0 vs 10/);
  assert.match(summary, /Weapon set II only passive stat differences .*Ignite Magnitude: 0 vs 20/);
});

// ---- Loadout backups ----

test("loadout backups preserve allocations and add uniquely named copies", () => {
  const original = addLoadout(readTreeState(memoryStorage()), {
    name: "Witch plan",
    className: "Witch",
    ascendancy: "Infernalist",
    nodes: [2, 3, 4],
    ascNodes: [50],
    sets: { "3": 1 },
    attrs: { "2": 3 },
    jewels: { "4": { text: "Jewel data", pob: true } },
  });
  const backup = exportLoadouts(original, "test");
  const imported = importLoadouts(original, backup, data.nodes, "test");
  assert.equal(imported.skipped, 0);
  assert.equal(imported.previousPatch, false);
  assert.equal(imported.state.loadouts.length, 2);
  const [old, copy] = imported.state.loadouts;
  assert.notEqual(copy.id, old.id);
  assert.deepEqual(copy, { ...old, id: copy.id, name: "Witch plan 2", updated: copy.updated });
});

test("loadout backups report unavailable passives and reject an invalid file", () => {
  const state = addLoadout(readTreeState(memoryStorage()), { name: "Old tree", nodes: [2, 999], sets: { "999": 1 } });
  const backup = exportLoadouts(state, "old");
  const imported = importLoadouts(state, backup, data.nodes, "test");
  assert.equal(imported.skipped, 1);
  assert.equal(imported.previousPatch, true);
  assert.deepEqual(imported.state.loadouts[1].nodes, [2]);
  assert.equal(imported.state.loadouts[1].sets, undefined);
  assert.throws(() => importLoadouts(state, "{", data.nodes, "test"), /valid loadout backup/);
  assert.throws(() => importLoadouts(state, backup.replace('"version": 1', '"version": 99'), data.nodes, "test"), /different version/);
  assert.equal(state.loadouts.length, 1);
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

test("the Tree tab remembers which patch's tree to show", () => {
  assert.equal(readTreeState(memoryStorage({ loadouts: [], treeVersion: "0_5" })).treeVersion, "0_5");
  assert.equal(readTreeState(memoryStorage({ loadouts: [], treeVersion: "../evil" })).treeVersion, undefined);
  assert.equal(readTreeState(memoryStorage({ loadouts: [] })).treeVersion, undefined);
});

test("the data carries the patch before as tree-<version>.json, with its own art and ascendancies", () => {
  const newest = JSON.parse(readFileSync("public/data/tree.json", "utf8")) as { version: string; versions: string[] };
  assert.equal(newest.versions[0], newest.version);
  for (const v of newest.versions.slice(1)) {
    const data = JSON.parse(readFileSync(`public/data/tree-${v}.json`, "utf8")) as TreeData & { version: string };
    assert.equal(data.version, v);
    const g = buildGraph(data);
    const art = JSON.parse(readFileSync(`public/data/tree-art-${v}/art.json`, "utf8")) as { version: string; icons: Record<string, number> };
    assert.equal(art.version, v);
    assert.deepEqual([...g.nodes.values()].filter((n) => n.kind !== "c" && art.icons[n.id] === undefined).map((n) => n.name), []);
    const asc = JSON.parse(readFileSync(`public/data/ascendancies-${v}.json`, "utf8")) as AscendancyData;
    assert.equal(asc.version, v);
    assert.ok(asc.ascendancies.length >= 20);
  }
});

test("loadout backups round-trip each Lessons in War choice and its dependent notables", () => {
  const data: AscendancyData = JSON.parse(readFileSync("public/data/ascendancies.json", "utf8"));
  const tree = JSON.parse(readFileSync("public/data/tree.json", "utf8"));
  const maa = data.ascendancies.find((a) => a.name === "Master at Arms")!;
  const owner = maa.nodes.find((n) => n.variants?.length)!;
  for (const pick of owner.variants!) {
    const gated = maa.nodes.find((n) => n.needs?.includes(pick.id))!;
    const other = maa.nodes.find((n) => n.needs?.length && !n.needs.includes(pick.id))!;
    const expected = [owner.id, pick.id, gated.id];
    const state = addLoadout(readTreeState(memoryStorage()), { ascendancy: maa.name, ascNodes: [...expected, other.id] });
    const restored = importLoadouts(state, exportLoadouts(state, tree.version), tree.nodes, tree.version, data.ascendancies);
    assert.deepEqual(restored.state.loadouts.at(-1)?.ascNodes, expected);
    assert.equal(restored.skipped, 1);
  }
});
