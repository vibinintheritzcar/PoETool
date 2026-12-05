import assert from "node:assert/strict";
import test from "node:test";
import { diffBuilds, diffIsEmpty } from "../apps/web/src/data/diff.ts";
import { rankPassives } from "../apps/web/src/data/passiveRanking.ts";

test("rank reachable main-tree nodes by measured gain per point", async () => {
  const notables = [
    { id: 1, name: "Small route", cost: 1 },
    { id: 2, name: "Large route", cost: 3 },
    { id: 3, name: "Out of budget", cost: 4 },
    { id: 4, name: "Subclass", cost: 1, ascendancy: "Witch" },
    { id: 5, name: "No usable output", cost: 1 },
    { id: 6, name: "Costs more than expected", cost: 1 },
  ];
  const tried = [];
  const engine = {
    async call(method, code, change) {
      assert.equal(code, "golden-code");
      if (method === "adviceContext") return { notables };
      const id = change.node;
      tried.push(id);
      const after = { CombinedDPS: id === 1 ? 112 : 130 };
      return { node: id, cost: id === 6 ? 4 : notables.find((n) => n.id === id).cost, before: { CombinedDPS: 100 }, after: id === 5 ? {} : after };
    },
  };
  const result = await rankPassives(engine, "golden-code", "dps", 3, new AbortController().signal);
  assert.deepEqual(tried, [1, 2, 5, 6]);
  assert.deepEqual(result.options.map(({ id, gain, cost }) => [id, gain, cost]), [[1, 12, 1], [2, 30, 3]]);
  assert.equal(result.measured, 2);
  assert.equal(result.failed, 2);
});

test("tree comparisons suppress mismatched versions and preserve empty matching trees", () => {
  const character = { allocated: [1], treeVersion: "0_4", gear: [] };
  const mismatch = diffBuilds(character, { allocated: [2], treeVersion: "0_5" });
  assert.equal(mismatch.treeVersionMismatch, true);
  assert.equal(mismatch.passives, null);
  assert.equal(diffIsEmpty(mismatch), false);
  const match = diffBuilds(character, { ...character });
  assert.deepEqual(match.passives, { missing: [], extra: [] });
  assert.equal(diffIsEmpty(match), true);
});
