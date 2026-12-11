import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildGraph, classStart, connected, type TreeData } from "../src/tree/graph.ts";
import { buildRoute, guideAt, guidePointsAt, inferOrder, stageAt } from "../src/tree/route.ts";
import type { BuildStage } from "../src/build/pob.ts";

// A tiny tree: start 1, a line 1-2-3-4(notable), a branch 2-5-6(keystone), and 3-7.
const tiny: TreeData = {
  version: "t",
  classes: { Warrior: 1 },
  nodes: {
    1: ["Start", "c", "", [], [2], 0, 0],
    2: ["a", "s", "", [], [1, 3, 5], 1, 0],
    3: ["b", "s", "", [], [2, 4, 7], 2, 0],
    4: ["Big", "n", "", [], [3], 3, 0],
    5: ["c", "s", "", [], [2, 6], 1, 1],
    6: ["Key", "k", "", [], [5], 1, 2],
    7: ["d", "s", "", [], [3], 2, 1],
  } as unknown as TreeData["nodes"],
};
const g = buildGraph(tiny);
const stage = (nodes: number[], level?: number): BuildStage => ({ title: `L${level}`, level, nodes, skills: [], gear: [] });

test("worked-out order walks to the nearest goal first, every prefix connected", () => {
  const order = inferOrder(g, new Set([1]), [7, 6, 5, 4, 3, 2]);
  // From 1: 2 is the only way; goals 4 (dist 3) and 6 (dist 3) tie on distance; 4 comes first by the reduce,
  // then 6 and its path, then the leftover small passive 7.
  assert.deepEqual(order.slice(0, 1), [2]);
  for (let i = 1; i <= order.length; i++) {
    const have = new Set([1, ...order.slice(0, i)]);
    assert.equal(connected(g, have, 1).size, have.size, `prefix ${i} is connected`);
  }
  assert.equal(order.at(-1), 7, "small passives with no goal come last");
});

test("the AI's goal order wins over distance", () => {
  const order = inferOrder(g, new Set([1]), [2, 3, 4, 5, 6], new Map([[6, 0], [4, 1]]));
  assert.deepEqual(order, [2, 5, 6, 3, 4]);
});

test("a given order (maxroll) is kept as is", () => {
  const r = buildRoute({ className: "Warrior", ordered: true, stages: [stage([2, 5, 6], 1), stage([2, 5, 6, 3, 7, 4], 20)] }, g);
  assert.deepEqual(r.order, [2, 5, 6, 3, 7, 4]);
  assert.equal(r.given, true);
});

test("the guide at a level takes the route until the points run out, and lists what's next", () => {
  const build = { className: "Warrior", ordered: true, stages: [stage([2, 5, 6, 3, 7, 4], 1)] };
  const r = buildRoute(build, g);
  const at3 = guideAt(r, build, g, 3, new Set([2]));
  assert.equal(at3.points, guidePointsAt(3));
  assert.deepEqual(at3.nodes, [2, 5, 6, 3, 7, 4].slice(0, at3.points));
  assert.deepEqual(
    at3.next.map((n) => n.id),
    [5, 6, 3, 7, 4],
    "everything after what I have, in order",
  );
  assert.ok(at3.next.every((n, i, a) => i === 0 || n.level >= a[i - 1].level), "levels go up");
});

test("a stage that refunds passives drops them from later levels", () => {
  const build = { className: "Warrior", ordered: true, stages: [stage([2, 3, 7], 1), stage([2, 5, 6], 40)] };
  const r = buildRoute(build, g);
  assert.deepEqual(r.order, [2, 3, 7, 5, 6]);
  assert.deepEqual(guideAt(r, build, g, 10).nodes, [2, 3, 7, 5, 6].slice(0, guidePointsAt(10)));
  assert.deepEqual(guideAt(r, build, g, 50).nodes, [2, 5, 6], "3 and 7 are refunded at the level 40 stage");
});

test("stages without a level belong to the one before", () => {
  assert.equal(stageAt([{ level: 1 }, { level: undefined }, { level: 22 }, { level: 70 }], 10), 1);
  assert.equal(stageAt([{ level: 1 }, { level: undefined }, { level: 22 }, { level: 70 }], 30), 2);
  assert.equal(stageAt([{ level: 1 }, { level: undefined }, { level: 22 }, { level: 70 }], 80), 3);
});

test("on the real tree, a PoB guide's worked-out route stays connected at every level", async () => {
  const data = JSON.parse(readFileSync("public/data/tree.json", "utf8")) as TreeData;
  const real = buildGraph(data);
  const start = classStart(real, "Warrior")!;
  // A guide stage: 40 passives grown outwards from the Warrior start, shuffled (PoB keeps no order).
  const grown: number[] = [];
  const seen = new Set([start]);
  let frontier = [start];
  while (grown.length < 40 && frontier.length) {
    const next: number[] = [];
    for (const id of frontier)
      for (const to of real.nodes.get(id)!.links)
        if (!seen.has(to) && real.nodes.get(to)!.kind !== "c" && grown.length < 40) {
          seen.add(to);
          grown.push(to);
          next.push(to);
        }
    frontier = next;
  }
  const shuffled = [...grown].sort((a, b) => (a * 7919) % 101 - (b * 7919) % 101);
  const build = { className: "Warrior", stages: [stage(shuffled, 1)] };
  const r = buildRoute(build, real);
  assert.equal(r.given, false);
  assert.equal(new Set(r.order).size, grown.length);
  for (const lvl of [2, 10, 20, 30]) {
    const at = guideAt(r, build, real, lvl);
    const have = new Set([start, ...at.nodes]);
    assert.equal(connected(real, have, start).size, have.size, `level ${lvl} is one connected tree`);
  }
});

test("travel passives fold into the notable or keystone they lead to", async () => {
  const { routeSteps } = await import("../src/tree/route.ts");
  const steps = routeSteps(g, [
    { id: 2, level: 2 },
    { id: 3, level: 3 },
    { id: 4, level: 4 },
    { id: 5, level: 5 },
    { id: 6, level: 6 },
    { id: 7, level: 7 },
  ]);
  assert.deepEqual(steps, [
    { goal: 4, level: 4, ids: [2, 3, 4] },
    { goal: 6, level: 6, ids: [5, 6] },
    { goal: 7, level: 7, ids: [7] },
  ]);
});

test("ascendancy points come with the trials", async () => {
  const { ascendancyPointsAt } = await import("../src/tree/route.ts");
  assert.deepEqual([10, 22, 40, 60, 90].map(ascendancyPointsAt), [0, 2, 4, 6, 8]);
});

test("the AI's goal order is read by name; goals it left out keep their place after", async () => {
  const { parseGoalOrder, guideGoals } = await import("../src/tree/routeGoals.ts");
  const big = { ...tiny, nodes: { ...tiny.nodes, 7: ["Third", "n", "", [], [3], 2, 1] } } as unknown as TreeData;
  const g2 = buildGraph(big);
  const goals = guideGoals({ stages: [stage([2, 3, 4, 5, 6, 7], 1)] }, g2);
  assert.deepEqual(goals, [4, 6, 7]);
  assert.deepEqual(parseGoalOrder('Sure! {"order": ["key", "Third", "Big"]}', goals, g2), [6, 7, 4]);
  assert.deepEqual(parseGoalOrder('{"order": ["Key", "Big", "Nope", "Big"]}', goals, g2), undefined, "too few real names");
  assert.equal(parseGoalOrder("no json", goals, g2), undefined);
});
