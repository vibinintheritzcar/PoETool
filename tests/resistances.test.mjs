import assert from "node:assert/strict";
import test from "node:test";
import { buildFromEngine, problemsFor } from "../apps/web/src/data/fromEngine.ts";
import { resistanceGap } from "../apps/web/src/data/stats.ts";

test("imported resistance warnings use PoB's gap and preserve unknown values", () => {
  const build = buildFromEngine({
    summary: {
      className: "Witch",
      level: 90,
      stats: {
        FireResist: 75, MissingFireResist: 10,
        ColdResist: 70, MissingColdResist: 0,
        LightningResist: 22,
      },
    },
    nodes: [],
  }, "fixture", "character");
  assert.deepEqual(problemsFor(build).map(({ id, title }) => [id, title]), [
    ["fire", "Fire resistance is 10 percentage points below the cap"],
  ]);
  assert.equal(resistanceGap("lightning", 22, build.resistanceGaps), undefined);
  assert.equal(resistanceGap("chaos", undefined, build.resistanceGaps), undefined);
  assert.equal(resistanceGap("cold", 70), 5);
});
