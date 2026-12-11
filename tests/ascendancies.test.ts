import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  ascendancySlug,
  findAscendancy,
  findAscendancyBySlug,
  formatPatch,
  groupByClass,
  nodeNeeds,
  pickedVariant,
  pickVariant,
  pointsSpent,
  slugFromHash,
  toggleAscendancyNode,
  type AscendancyData,
  type AscendancyTree,
} from "../src/ascendancies/data.ts";

const sampleTree: AscendancyTree = {
  name: "Test Ascendancy",
  className: "Monk",
  changedNotables: 1,
  nodes: [
    { id: 1, name: "Start", kind: "x", x: 500, y: 800, stats: [], links: [2, 5] },
    { id: 2, name: "Small A", kind: "s", x: 400, y: 600, stats: ["+10% Damage"], links: [1, 3] },
    { id: 3, name: "Notable A", kind: "n", x: 350, y: 400, stats: ["Big buff"], links: [2, 4], change: "reworked", prevStats: ["Old buff"] },
    { id: 4, name: "Notable A2", kind: "n", x: 350, y: 200, stats: ["Bigger buff"], links: [3] },
    { id: 5, name: "Small B", kind: "s", x: 600, y: 600, stats: ["+10% Defence"], links: [1, 6] },
    { id: 6, name: "Notable B", kind: "n", x: 650, y: 400, stats: ["Huge defence"], links: [5] },
  ],
};

test("formatPatch turns underscore versions into dotted patch strings", () => {
  assert.equal(formatPatch("0_5"), "0.5");
  assert.equal(formatPatch(undefined), "");
});

test("toggleAscendancyNode allocates shortest path, enforces cap, and prunes disconnected nodes", () => {
  // Clicking Notable A allocates Small A + Notable A (2 points; start is free).
  const s1 = toggleAscendancyNode(sampleTree, new Set(), 3, 8);
  assert.deepEqual([...s1].sort((a, b) => a - b), [1, 2, 3]);
  assert.equal(pointsSpent(sampleTree, s1), 2);

  // Clicking Notable A2 extends from Notable A (+1 point = 3 points).
  const s2 = toggleAscendancyNode(sampleTree, s1, 4, 8);
  assert.deepEqual([...s2].sort((a, b) => a - b), [1, 2, 3, 4]);
  assert.equal(pointsSpent(sampleTree, s2), 3);

  // Respects maxPoints cap: if cap is 3, adding Small B + Notable B (+2) is ignored.
  const capped = toggleAscendancyNode(sampleTree, s2, 6, 3);
  assert.deepEqual([...capped].sort((a, b) => a - b), [1, 2, 3, 4]);

  // Removing Small A prunes Notable A and Notable A2, leaving only Start.
  const pruned = toggleAscendancyNode(sampleTree, s2, 2, 8);
  assert.deepEqual([...pruned], [1]);
  assert.equal(pointsSpent(sampleTree, pruned), 0);
});

test("committed ascendancies.json loads cleanly with 1.0 trees and 0.5 diff", () => {
  const data = JSON.parse(readFileSync("public/data/ascendancies.json", "utf8")) as AscendancyData;
  assert.equal(data.version, "1_0");
  assert.equal(data.prevVersion, "0_5");
  assert.ok(data.ascendancies.length >= 20);
  const groups = groupByClass(data.ascendancies);
  assert.ok(groups.length >= 8);
  const bloodMage = findAscendancy(data.ascendancies, "blood mage");
  assert.equal(bloodMage?.name, "Blood Mage");
  assert.ok((bloodMage?.changedNotables ?? 0) > 0);
  for (const name of ["Knight", "Master at Arms", "Assassin", "Infiltrator"]) {
    assert.equal(findAscendancy(data.ascendancies, name)?.isNew, true, `${name} is new in 1.0`);
  }
  assert.ok(groups.some((g) => g.className === "Duelist") && groups.some((g) => g.className === "Shadow"));
  assert.equal(ascendancySlug("Smith of Kitava"), "smith-of-kitava");
  assert.equal(findAscendancyBySlug(data.ascendancies, "blood-mage")?.name, "Blood Mage");
  assert.equal(slugFromHash("#/ascendancies/blood-mage"), "blood-mage");
  assert.equal(slugFromHash("#/ascendancies"), undefined);
});

test("Master at Arms: style notables wait for the Lessons in War pick, and leave with it", () => {
  const data = JSON.parse(readFileSync("public/data/ascendancies.json", "utf8")) as AscendancyData;
  const maa = data.ascendancies.find((a) => a.name === "Master at Arms")!;
  const lessons = maa.nodes.find((n) => n.name === "Lessons in War")!;
  const molten = maa.nodes.find((n) => n.name === "Molten Offering")!;
  const forge = lessons.variants!.find((v) => v.name === "Forge of the Molten One")!;
  assert.deepEqual(molten.needs, [forge.id]);

  let plan = toggleAscendancyNode(maa, new Set(), lessons.id, 8);
  assert.ok(plan.has(lessons.id));
  assert.equal(nodeNeeds(maa, molten, plan)?.met, false);
  assert.deepEqual(nodeNeeds(maa, molten, plan)?.names, ["Forge of the Molten One"]);
  assert.equal(toggleAscendancyNode(maa, plan, molten.id, 8).has(molten.id), false, "no pick yet");

  plan = pickVariant(maa, plan, lessons.id, forge.id);
  assert.equal(pickedVariant(lessons, plan), forge.id);
  const spent = pointsSpent(maa, plan);
  plan = toggleAscendancyNode(maa, plan, molten.id, 8);
  assert.ok(plan.has(molten.id));
  assert.equal(pointsSpent(maa, plan), spent + 1, "the pick costs no point");

  const other = lessons.variants!.find((v) => v.id !== forge.id)!;
  const switched = pickVariant(maa, plan, lessons.id, other.id);
  assert.equal(switched.has(molten.id), false, "another style drops this style's notables");
  const refunded = toggleAscendancyNode(maa, plan, lessons.id, 8);
  assert.equal(refunded.has(forge.id), false, "refunding Lessons in War drops its pick");
  assert.equal(refunded.has(molten.id), false);
});
