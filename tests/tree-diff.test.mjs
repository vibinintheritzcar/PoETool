import assert from "node:assert/strict";
import test from "node:test";
import { diffBuilds, diffIsEmpty } from "../apps/web/src/data/diff.ts";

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
