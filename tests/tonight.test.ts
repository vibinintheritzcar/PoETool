import { test } from "node:test";
import assert from "node:assert/strict";
import { marketSummary, parsePlan } from "../src/tonight/plan.ts";
import type { PriceList } from "../src/data/prices.ts";

test("a plan is read from the reply, with bad fields cleaned up", () => {
  const plan = parsePlan(
    'Here you go:\n```json\n{"headline": "Run Breach for an hour", "minutes": "60", "steps": [{"title": "Run 6 Breach maps", "detail": "Splinters sell well.", "minutes": 40, "kind": "run"}, {"title": "Sell splinters", "kind": "trade"}, {"detail": "no title"}], "sell": ["Breach Splinter", ""], "buy": [], "tip": "Bring a movement skill."}\n```',
  );
  assert.ok(plan);
  assert.equal(plan.headline, "Run Breach for an hour");
  assert.equal(plan.minutes, 60);
  assert.deepEqual(
    plan.steps.map((s) => [s.title, s.kind, s.minutes]),
    [
      ["Run 6 Breach maps", "run", 40],
      ["Sell splinters", "do", undefined],
    ],
  );
  assert.deepEqual(plan.sell, ["Breach Splinter"]);
  assert.equal(plan.tip, "Bring a movement skill.");
  assert.equal(parsePlan("no json here"), undefined);
  assert.equal(parsePlan('{"headline": "x", "steps": []}'), undefined);
});

test("the market summary keeps liquid items, groups them and lists risers", () => {
  const list: PriceList = {
    league: "Runes of Aldur",
    updated: "2026-12-10",
    exalted: 500,
    prices: {
      "Divine Orb": { v: 1, n: 1000, d: 2, cat: "Currency" },
      "Perfect Jeweller's Orb": { v: 0.5, n: 300, d: 45, cat: "Currency" },
      "Rare Thing": { v: 90, n: 1, cat: "Currency" },
      "Omen of Light": { v: 0.02, n: 50, d: 10, cat: "Ritual" },
      Redbeak: { v: 3, n: 40, cat: "UniqueWeapons" },
    },
  };
  const text = marketSummary(list, true);
  assert.match(text, /Runes of Aldur, last league/);
  assert.match(text, /- currency: Divine Orb 1\.0 div, Perfect Jeweller's Orb 250 ex/);
  assert.match(text, /- Ritual \(omens\): Omen of Light 10 ex/);
  assert.doesNotMatch(text, /Rare Thing/); // one listing: not a real price
  assert.doesNotMatch(text, /Redbeak/); // uniques aren't farming targets
  assert.match(text, /Rising over 7 days: Perfect Jeweller's Orb 250 ex \(\+45%\)/);
});
