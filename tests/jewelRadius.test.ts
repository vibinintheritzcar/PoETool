import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildGraph, formatStat, scaleStat, sumStats, type TreeData } from "../src/tree/graph.ts";
import { describeTree } from "../src/tree/describe.ts";
import { jewelRadii, nodesInRadius, parseJewel, RADIUS_SIZE, readRadiusJewel, treeStatLines } from "../src/tree/jewels.ts";
import { compareLoadoutStats, type Jewel, type Loadout, type TreeState } from "../src/tree/store.ts";

// A tiny tree along a line: the class start, a jewel socket at 0,0 and passives at set distances.
//   start(-400) - socket(0) - small(500, Cold) - notable(1000, Strength) - far small(5000, Cold)
//   attribute (300, 300) hangs off the socket.
const data: TreeData = {
  version: "test",
  nodes: {
    1: ["Start", "c", "", [], [10], -400, 0],
    10: ["Jewel Socket", "j", "", [], [1, 11, 13], 0, 0],
    11: ["Cold Damage", "s", "", ["10% increased Cold Damage"], [10, 12], 500, 0],
    12: ["Brute Force", "n", "", ["+10 to Strength", "20% increased maximum Life"], [11, 14], 1000, 0],
    13: ["Attribute", "a", "", ["+5 to any Attribute"], [10], 300, 300],
    14: ["Far Cold", "s", "", ["10% increased Cold Damage"], [12], 5000, 0],
    15: ["Unallocated Evasion", "s", "", ["8% increased Evasion Rating"], [10], 0, 600],
  } as unknown as TreeData["nodes"],
};
const g = buildGraph(data);
const ALL = [1, 10, 11, 12, 13, 14];

/** A Ctrl+C jewel in the game's format. */
const ctrlC = (rarity: string, name: string, base: string | undefined, radius: string | undefined, mods: string[]) =>
  [
    "Item Class: Jewels",
    `Rarity: ${rarity}`,
    name,
    ...(base ? [base] : []),
    "--------",
    ...(radius ? [`Radius: ${radius}`, "--------"] : []),
    "Item Level: 81",
    "--------",
    ...mods,
    "--------",
    "Place into an allocated Jewel Socket on the Passive Skill Tree. Right click to remove from the Socket.",
  ].join("\n");

const totals = (jewels: Record<string, Jewel>, ids = ALL, attrs?: Map<number, 1 | 2 | 3>) => {
  const out = treeStatLines(g, ids, { jewels, own: true, attrs });
  return { lines: [...sumStats(out.lines)].map(([t, v]) => formatStat(t, v)), notes: out.notes };
};

// Against the Darkness: a unique Time-Lost Diamond (mod wording from the wiki's list of its mods).
const againstTheDarkness = ctrlC("Unique", "Against the Darkness", "Time-Lost Diamond", "Medium", [
  "Small Passive Skills in Radius also grant +8 to maximum Life",
  "Notable Passive Skills in Radius also grant +1% to Maximum Fire Resistance",
]);

test("scaleStat scales the amount, not thresholds or verbatim lines", () => {
  assert.equal(scaleStat("10% increased Cold Damage", 1.25), "12.5% increased Cold Damage");
  assert.equal(scaleStat("+10 to Strength", 0.5), "+5 to Strength");
  assert.equal(scaleStat("Adds 2 to 4 Fire Damage to Attacks", 2), "Adds 4 to 8 Fire Damage to Attacks");
  assert.equal(scaleStat("10% increased Damage while you have at least 100 Strength", 2), "20% increased Damage while you have at least 100 Strength");
  assert.equal(scaleStat("Gain 1 Rage on Melee Hit, up to 10", 2), undefined);
});

test("a radius jewel's size comes from its Radius line, an upgrade, or the wiki for uniques", () => {
  const atd = readRadiusJewel(10, parseJewel({ text: againstTheDarkness })!, againstTheDarkness);
  assert.equal(atd.size, "Medium");
  assert.equal(atd.radius, RADIUS_SIZE.Medium);
  assert.equal(atd.grants.length, 2);
  assert.deepEqual(atd.own, []);
  const noLine = againstTheDarkness.replace("Radius: Medium\n--------\n", "");
  assert.equal(readRadiusJewel(10, parseJewel({ text: noLine })!, noLine).size, "Medium");
  const upgraded = ctrlC("Magic", "Time-Lost Ruby of Rending", undefined, "Small", ["Upgrades Radius to Large", "Small Passive Skills in Radius also grant 2% increased Attack Damage"]);
  assert.equal(readRadiusJewel(10, parseJewel({ text: upgraded })!, upgraded).size, "Large");
  // Path of Building keeps the radius as a "Radius: Large" line too.
  const pob = "Rarity: MAGIC\nTime-Lost Sapphire of Thought\nRadius: Large\nItem Level: 80\nImplicits: 0\nNotable Passive Skills in Radius also grant 3% increased Spell Damage";
  const pj = readRadiusJewel(10, parseJewel({ text: pob, pob: true })!, pob);
  assert.equal(pj.size, "Large");
  assert.deepEqual(pj.grants.map((x) => x.line), ["3% increased Spell Damage"]);
});

test("'also grant' lines count once per small or notable passive taken in radius", () => {
  const { lines, notes } = totals({ "10": { text: againstTheDarkness } });
  // Small passives in Medium radius: 11 only (14 is far, 13 is an Attribute, 15 isn't taken).
  assert.ok(lines.includes("+8 to maximum Life"), lines.join(" | "));
  assert.ok(lines.includes("+1% to Maximum Fire Resistance"));
  assert.ok(lines.includes("20% increased Cold Damage")); // the passives themselves still count
  assert.deepEqual(notes, []);
  // The socket isn't taken: the jewel does nothing.
  assert.deepEqual(totals({ "10": { text: againstTheDarkness } }, [1, 11, 12]).lines.filter((l) => /Life$|Fire Resistance/.test(l) && !/increased maximum Life/.test(l)), []);
});

test("increased effect of small or notable passives scales them; 'grant nothing' drops them", () => {
  const effect = ctrlC("Magic", "Time-Lost Emerald of Potency", undefined, "Medium", ["25% increased Effect of Small Passive Skills in Radius"]);
  let { lines } = totals({ "10": { text: effect } });
  // 11 is in radius (12.5%), 14 isn't (10%).
  assert.ok(lines.includes("22.5% increased Cold Damage"), lines.join(" | "));
  const notable = ctrlC("Magic", "Time-Lost Ruby", undefined, "Medium", ["50% increased Effect of Notable Passive Skills in Radius"]);
  ({ lines } = totals({ "10": { text: notable } }));
  assert.ok(lines.includes("+15 to Strength") && lines.includes("30% increased maximum Life"), lines.join(" | "));
  const nothing = ctrlC("Unique", "Test Unique", "Diamond", "Medium", ["Notable Passive Skills in Radius grant nothing"]);
  ({ lines } = totals({ "10": { text: nothing } }));
  assert.ok(!lines.some((l) => /Strength|maximum Life/.test(l)), lines.join(" | "));
});

test("transforms rewrite the passives in radius: damage types, attributes, life to energy shield", () => {
  const fire = ctrlC("Magic", "Time-Lost Ruby of Embers", undefined, "Medium", ["Increases and Reductions to Cold and Lightning Damage in Radius are transformed to apply to Fire Damage"]);
  let { lines } = totals({ "10": { text: fire } });
  assert.ok(lines.includes("10% increased Fire Damage") && lines.includes("10% increased Cold Damage"), lines.join(" | "));
  // Ctrl+C may break the line in two.
  const broken = fire.replace("to Cold and", "to\nCold and");
  ({ lines } = totals({ "10": { text: broken } }));
  assert.ok(lines.includes("10% increased Fire Damage"), lines.join(" | "));
  const attrs = ctrlC("Unique", "Test Unique", "Ruby", "Medium", ["Strength from Passives in Radius is Transformed to Dexterity"]);
  ({ lines } = totals({ "10": { text: attrs } }, ALL, new Map([[13, 1]])));
  assert.ok(lines.includes("+15 to Dexterity") && !lines.some((l) => /Strength/.test(l)), lines.join(" | "));
  const es = ctrlC("Unique", "Test Unique", "Sapphire", "Medium", ["Increases and Reductions to Life in Radius are Transformed to apply to Energy Shield"]);
  ({ lines } = totals({ "10": { text: es } }));
  assert.ok(lines.includes("20% increased maximum Energy Shield"), lines.join(" | "));
});

test("unallocated small passives in radius can be granted", () => {
  const j = ctrlC("Unique", "Test Unique", "Diamond", "Medium", ["Grants all bonuses of Unallocated Small Passive Skills in Radius"]);
  const { lines } = totals({ "10": { text: j } });
  assert.ok(lines.includes("8% increased Evasion Rating"), lines.join(" | "));
});

test("radius text it can't work out stays counted as before, with a note", () => {
  const timeless = ctrlC("Unique", "Heroic Tragedy", "Timeless Jewel", "Very Large", ["Remembering 4000 songworthy deeds by the line of Vorana", "Passives in radius are Conquered by the Kalguur", "Historic"]);
  let { lines, notes } = totals({ "10": { text: timeless } });
  assert.ok(lines.includes("Passives in radius are Conquered by the Kalguur"));
  assert.deepEqual(notes, ["Heroic Tragedy: its radius effect isn't counted."]);
  // A radius mod but no radius on the text (and not a unique we know): counted verbatim.
  const noRadius = ctrlC("Magic", "Time-Lost Emerald of Potency", undefined, undefined, ["25% increased Effect of Small Passive Skills in Radius", "+5 to Dexterity"]);
  ({ lines, notes } = totals({ "10": { text: noRadius } }));
  assert.ok(lines.includes("25% increased Effect of Small Passive Skills in Radius") && lines.includes("+5 to Dexterity"));
  assert.ok(lines.includes("20% increased Cold Damage"));
  assert.deepEqual(notes, ["Time-Lost Emerald of Potency: its radius effect isn't counted (the radius isn't on its text)."]);
  // A plain jewel: its own mods, no note.
  const ruby = ctrlC("Rare", "Gloom Spark", "Ruby", undefined, ["+12% to Fire Resistance", "10% increased Fire Damage"]);
  ({ lines, notes } = totals({ "10": { text: ruby } }));
  assert.ok(lines.includes("+12% to Fire Resistance") && lines.includes("10% increased Fire Damage"));
  assert.deepEqual(notes, []);
});

test("weapon set passives in radius are changed too, and the jewel's own mods count once", () => {
  const { lines } = treeStatLines(g, [11], { jewels: { "10": { text: againstTheDarkness } }, allocated: ALL });
  assert.deepEqual(lines, ["10% increased Cold Damage", "+8 to maximum Life"]);
});

test("compare counts jewels and their radius effects", () => {
  const base: Loadout = { id: "a", name: "A", nodes: ALL, ascNodes: [], updated: "" } as Loadout;
  const withJewel: Loadout = { ...base, id: "b", name: "B", jewels: { "10": { text: againstTheDarkness } } };
  const [main] = compareLoadoutStats(g, base, withJewel);
  assert.equal(main.mode, 0);
  const life = main.stats.find((d) => d.template === "+# to maximum Life");
  assert.deepEqual(life && [life.a, life.b], [[], [8]]);
});

test("the real tree: radii reach the passives around a socket, and the chat sees the effect", () => {
  const real = buildGraph(JSON.parse(readFileSync("public/data/tree.json", "utf8")) as TreeData);
  const socket = [...real.nodes.values()].find((n) => n.kind === "j")!.id;
  const small = nodesInRadius(real, socket, RADIUS_SIZE.Small);
  const large = nodesInRadius(real, socket, RADIUS_SIZE.Large);
  assert.ok(small.length > 5 && large.length > small.length, `${small.length} / ${large.length}`);
  assert.ok(small.every((id) => large.includes(id)));
  const inSmall = small.find((id) => real.nodes.get(id)!.kind === "s")!;
  assert.equal(jewelRadii(real, { [socket]: { text: againstTheDarkness } }, [socket]).get(socket), RADIUS_SIZE.Medium);
  const state: TreeState = { loadouts: [{ id: "a", name: "A", nodes: [socket, inSmall], ascNodes: [], jewels: { [socket]: { text: againstTheDarkness } }, updated: "" } as Loadout], activeId: "a", questPoints: 24 } as TreeState;
  const text = describeTree(real, [], state, 90);
  assert.match(text, /\+8 to maximum Life/);
});
