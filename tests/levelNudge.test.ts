import { test } from "node:test";
import assert from "node:assert/strict";
import { buildGraph, type TreeData } from "../src/tree/graph.ts";
import { buildRoute } from "../src/tree/route.ts";
import { cardChange, levelNudge, nudgeText, turnQuestion } from "../src/tree/levelNudge.ts";
import type { BuildStage } from "../src/build/pob.ts";

// Start 1; a line 1-2-3-4(notable); a branch 2-5-6(keystone).
const tiny: TreeData = {
  version: "t",
  classes: { Warrior: 1 },
  nodes: {
    1: ["Start", "c", "", [], [2], 0, 0],
    2: ["a", "s", "", [], [1, 3, 5], 1, 0],
    3: ["b", "s", "", [], [2, 4], 2, 0],
    4: ["Brutal", "n", "", [], [3], 3, 0],
    5: ["c", "s", "", [], [2, 6], 1, 1],
    6: ["Resolute Technique", "k", "", [], [5], 1, 2],
  } as unknown as TreeData["nodes"],
};
const g = buildGraph(tiny);
const stage = (title: string, nodes: number[], level?: number): BuildStage => ({ title, level, nodes, skills: [], gear: [] });
const build = { className: "Warrior", ordered: true, stages: [stage("Act 1", [2, 3, 4], 1), stage("Act 2", [2, 3, 4, 5, 6], 4)] };
const route = buildRoute(build, g);

test("the nudge names the guide's next notable, with the passives on the way", () => {
  const n = levelNudge(2, 3, { build, route, graph: g, mine: new Set([2]) });
  assert.equal(n.points, 1);
  assert.equal(n.take[0].name, "Brutal");
  assert.equal(n.take[0].via, 1);
  assert.match(nudgeText(n), /^1 new passive point: (take|next, at level \d+,) Brutal \(via 1 passive\)/);
});

test("a new guide stage and a keystone are turning points", () => {
  const n = levelNudge(3, 5, { build, route, graph: g, mine: new Set([2, 3, 4]) });
  assert.ok(n.turns.some((t) => t.includes("Act 2")), n.turns.join(" | "));
  assert.equal(n.take[0].name, "Resolute Technique");
  assert.match(turnQuestion(n, "Brakka"), /^I just reached level 5 on Brakka, and the guide's next stage starts: Act 2/);
});

test("ascendancy trials are turning points, a plain level isn't", () => {
  assert.ok(levelNudge(21, 22, { build, route, graph: g, mine: new Set([2, 3, 4, 5, 6]) }).turns.some((t) => t.includes("ascendancy")));
  assert.deepEqual(levelNudge(23, 24).turns, []);
  assert.equal(nudgeText(levelNudge(23, 25)), "2 new passive points.");
});

test("a logged level-up fills the card, but not for another character", () => {
  assert.deepEqual(cardChange({}, { name: "Brakka", class: "Warrior", level: 2 }).change, { level: 2, name: "Brakka", class: "Warrior" });
  assert.deepEqual(cardChange({ name: "Brakka", class: "Warrior", level: 30 }, { name: "Brakka", class: "Titan", level: 31 }).change, { level: 31, ascendancy: "Titan" });
  assert.deepEqual(cardChange({ name: "Brakka", level: 30 }, { name: "AltWitch", class: "Witch", level: 3 }), { other: true });
});
