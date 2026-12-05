import assert from "node:assert/strict";
import test from "node:test";
import { chooseSteps, measureCandidates, measurePairs } from "../apps/web/src/data/ranking.ts";

const before = { CombinedDPS: 100, TotalEHP: 1000, ColdResist: 45, MissingColdResist: 30 };
const after = (dps, ehp, extra = {}) => ({ ...before, CombinedDPS: dps, TotalEHP: ehp, ...extra });

const character = {
  id: "c",
  source: "engine",
  code: "code",
  allocated: [1],
  treeVersion: "0_4",
  resistanceGaps: { cold: 30, fire: 0 },
};
const target = {
  id: "t",
  source: "engine",
  allocated: [1, 50],
  treeVersion: "0_4",
  gear: [{ slot: "Belt", name: "Belt", base: "Utility Belt", rarity: "rare", mods: ["+20 to Strength"], raw: "Rarity: RARE\nBelt" }],
};

function fakeEngine() {
  const requests = [];
  return {
    requests,
    async call(method, code, request) {
      assert.equal(method, "rank");
      assert.equal(code, "code");
      requests.push(request);
      const options = {
        fixes: [
          {
            element: "Cold",
            amount: 30,
            line: "+30% to Cold Resistance",
            slot: "Helmet",
            base: "Greathelm",
            after: after(100, 1150, { ColdResist: 75 }),
          },
        ],
        gems: [
          { name: "Fire Penetration I", family: "Fire Penetration", after: after(150, 1000) },
          { name: "Fire Penetration II", family: "Fire Penetration", after: after(180, 1000) },
          { name: "Hit and Run", family: "Hit and Run", after: after(140, 1000) },
          { name: "Rapid Attacks", family: "Rapid Attacks", after: after(130, 1000) },
          { name: "Barely", family: "Barely", after: after(100.5, 1000) },
        ],
        passives: [
          { id: 7, name: "Cheap", cost: 1, after: after(110, 1000) },
          { id: 8, name: "Far", cost: 12, after: after(160, 1000) },
          { id: 9, name: "Sturdy", cost: 2, after: after(98, 1100) },
        ],
        gear: [{ slot: "Belt", name: "Belt", base: "Utility Belt", rarity: "RARE", replaces: "Old Belt", after: after(100, 1090) }],
      }[request.kind];
      return { before, options, skill: request.kind === "gems" ? "Molten Blast" : undefined };
    },
  };
}

test("every kind is measured, with the target's missing passives and its items", async () => {
  const engine = fakeEngine();
  const ranking = await measureCandidates(engine, character, target);
  assert.deepEqual(
    engine.requests.map((r) => r.kind),
    ["fixes", "gems", "passives", "gear"],
  );
  assert.deepEqual(engine.requests[0].fixes, [{ element: "Cold", amount: 30 }]);
  assert.deepEqual(engine.requests[2].target, [50]);
  assert.deepEqual(engine.requests[3].gear, [{ slot: "Belt", raw: "Rarity: RARE\nBelt" }]);
  assert.equal(ranking.measured, 10);
  assert.deepEqual(ranking.failed, []);
});

test("fixes come first, families collapse, three per kind, and gains below 1% are left out", async () => {
  const ranking = await measureCandidates(fakeEngine(), character, target);
  const ids = chooseSteps(ranking, "damage").map((s) => s.id);
  assert.equal(ids[0], "rank-fix-cold");
  assert.ok(ids.includes("rank-gem-fire-penetration-ii"));
  assert.ok(!ids.includes("rank-gem-fire-penetration-i"), "Only the best support of a family is a step");
  assert.ok(!ids.includes("rank-gem-barely"), "A gain under 1% isn't a step");
  assert.equal(ids.filter((id) => id.startsWith("rank-gem-")).length, 3);
  // Beyond three points a passive counts per point: 60% for 12 points scores 15, ahead of 10% for one.
  assert.ok(ids.indexOf("rank-passive-8") < ids.indexOf("rank-passive-7"));
  assert.ok(!ids.includes("rank-passive-9"), "A damage loss isn't a damage step");
});

test("the toughness goal ranks toughness, and shows its trade-offs", async () => {
  const ranking = await measureCandidates(fakeEngine(), character, target);
  const steps = chooseSteps(ranking, "toughness");
  assert.deepEqual(
    steps.map((s) => s.id),
    // The belt's 9% beats the passive's 10% once its 2% damage loss counts.
    ["rank-fix-cold", "rank-gear-belt", "rank-passive-9"],
  );
  assert.equal(steps[1].title, "Get a belt like your target's");
  assert.equal(steps[2].headline, "+10% toughness, −2% damage");
});

test("a kind that fails is reported and the others still rank", async () => {
  const engine = fakeEngine();
  const call = engine.call;
  engine.call = async (method, code, request) => {
    if (request.kind === "gems") throw new Error("no main skill");
    return call(method, code, request);
  };
  const ranking = await measureCandidates(engine, character, null);
  assert.deepEqual(ranking.failed, ["gems"]);
  assert.ok(chooseSteps(ranking, "balanced").length > 0);
});

test("a minion build's damage is its minion's, and a player's own damage wins when it has some", async () => {
  const { statsFromEngine } = await import("../apps/web/src/data/fromEngine.ts");
  assert.equal(statsFromEngine({ CombinedDPS: 0, TotalDPS: 0, MinionDPS: 1899 }).dps, 1899);
  assert.equal(statsFromEngine({ CombinedDPS: 300, MinionDPS: 50 }).dps, 300);
  assert.equal(statsFromEngine({ CombinedDPS: 0 }).dps, 0);
});

test("with no named main skill or almost no damage, damage isn't ranked", async () => {
  const engine = {
    async call(method, code, request) {
      const before = { CombinedDPS: 3, TotalEHP: 1000 };
      if (request.kind === "gems")
        return { before, options: [{ name: "Fiery Death", family: "Fiery Death", after: { CombinedDPS: 5000, TotalEHP: 1000 } }] };
      if (request.kind === "passives")
        return {
          before,
          options: [
            { id: 1, name: "Big", cost: 1, after: { CombinedDPS: 900, TotalEHP: 1000 } },
            { id: 2, name: "Tough", cost: 1, after: { CombinedDPS: 3, TotalEHP: 1100 } },
          ],
        };
      return { before, options: [] };
    },
  };
  const ranking = await measureCandidates(engine, { ...character, resistanceGaps: {} }, null);
  assert.deepEqual(
    chooseSteps(ranking, "balanced").map((s) => s.id),
    ["rank-passive-2"],
  );
});

test("pairs: compounding isn't a synergy; a real interaction is kept (D31)", async () => {
  const ranking = await measureCandidates(fakeEngine(), character, target);
  const calls = [];
  const engine = {
    async call(method, code, changes) {
      assert.equal(method, "apply");
      calls.push(changes);
      const alone = changes.map((ch) => ranking.candidates.find((c) => c.step.change === ch));
      const names = alone.map((c) => c.step.id).sort().join("+");
      // Fire Penetration II (+80%) and Hit and Run (+40%) compound to +152%; this pair interacts.
      // Every other pair compounds exactly.
      const dps = names === "rank-gem-fire-penetration-ii+rank-gem-hit-and-run" ? 280 : 100 * alone.reduce((m, c) => m * (1 + c.dps / 100), 1);
      return { before, after: after(dps, 1000), code: "x", skipped: [] };
    },
  };
  const pairs = await measurePairs(engine, "code", ranking);
  assert.ok(calls.length >= 1 && calls.length <= 6);
  assert.ok(calls.every((c) => c.length === 2 && c.every((x) => x.kind !== "fix")));
  assert.equal(pairs.length, 1);
  assert.deepEqual([...pairs[0].ids].sort(), ["rank-gem-fire-penetration-ii", "rank-gem-hit-and-run"]);
  assert.equal(Math.round(pairs[0].together.dps), 180);
});
