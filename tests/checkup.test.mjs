import assert from "node:assert/strict";
import test from "node:test";
import { checkupProblem, problemsFor } from "../apps/web/src/data/fromEngine.ts";

test("each check-up finding gets a plain sentence and a severity", () => {
  const attr = checkupProblem({ kind: "attribute", attribute: "Strength", need: 157, have: 120, from: "Molten Blast" }, 90, 0);
  assert.equal(attr.severity, "high");
  assert.equal(attr.title, "Not enough Strength for Molten Blast");
  assert.match(attr.detail, /needs 157 Strength and you have 120.*37 more/);
  const cost = checkupProblem({ kind: "cost", pool: "Mana", skills: ["Arc", "Spark", "Frost Wall"] }, 50, 1);
  assert.equal(cost.title, "Not enough Mana to use Arc, Spark and Frost Wall");
  assert.equal(checkupProblem({ kind: "movement", speed: 0.92 }, 50, 2).title, "You move 8% slower than normal");
  const gem = checkupProblem({ kind: "gem", skill: "Arc", gemLevel: 5, usable: 12, main: false }, 50, 3);
  assert.equal(gem.severity, "medium");
  assert.match(gem.detail, /character level 50.*level 12/);
  assert.equal(
    checkupProblem({ kind: "reserved", pool: "Spirit", over: 30 }, 50, 4).title,
    "Your skills reserve more Spirit than you have",
  );
});

test("urgent check-up findings sort with urgent resistance gaps", () => {
  const build = {
    source: "engine",
    level: 60,
    stats: { fire: 75, cold: 75, lightning: 75, chaos: 0 },
    resistanceGaps: { fire: 0, cold: 0, lightning: 0 },
    checkup: [
      { kind: "movement", speed: 0.9 },
      { kind: "reserved", pool: "Spirit", over: 10 },
    ],
  };
  const problems = problemsFor(build);
  assert.deepEqual(
    problems.map((p) => p.severity),
    ["high", "medium"],
  );
  assert.match(problems[0].title, /Spirit/);
});
