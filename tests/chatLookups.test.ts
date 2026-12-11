import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { stripMeta } from "../src/ai/agent.ts";
import type { Tree } from "../src/build/compare.ts";
import { findInPage } from "../src/data/wikiSnapshot.ts";
import { describePassiveLookup, lookupPassive } from "../src/tree/lookup.ts";

test("the model's talk about its lookups is dropped from the answer", () => {
  assert.equal(stripMeta("I'll answer now with what the tools returned — no more lookups.\n\nDivine Orb: 538 ex."), "Divine Orb: 538 ex.");
  assert.equal(stripMeta("Okay, let me answer with what I found.\nKeep it."), "Keep it.");
  assert.equal(stripMeta("I'll keep this short: Point Blank is gone in 1.0."), "I'll keep this short: Point Blank is gone in 1.0.", "a real answer stays");
  assert.equal(stripMeta("I'll answer now with what I found."), "I'll answer now with what I found.", "never empties the answer");
});

test("find pulls just the matching lines, with their headings, out of a long page", () => {
  const page = "## Ranger\n- Point Blank has been removed.\n- Far Shot now scales.\n## Witch\n- Something else.";
  assert.equal(findInPage(page, "point blank"), "## Ranger\n- Point Blank has been removed.");
  assert.equal(findInPage(page, "nothing here"), undefined);
});

const now = JSON.parse(readFileSync("public/data/tree.json", "utf8")) as { version: string; nodes: Tree };
const before = JSON.parse(readFileSync("public/data/tree-0_5.json", "utf8")) as { version: string; nodes: Tree };

test("lookup_passive says a 0.5 Deadeye passive is gone from the 1.0 tree", () => {
  const hits = lookupPassive("Point Blank", now.nodes, before.nodes);
  assert.equal(hits[0]?.name, "Point Blank");
  assert.equal(hits[0]?.removed, true);
  const text = describePassiveLookup(hits, "1.0", "0.5");
  assert.match(text, /Point Blank \(Deadeye ascendancy [a-z ]+\): NOT in the 1\.0 tree; removed since 0\.5/);
});

test("lookup_passive finds current keystones by name, and by stat words", () => {
  const ks = Object.values(now.nodes).find((n) => n[1] === "k")!;
  const hit = lookupPassive(ks[0], now.nodes, before.nodes)[0];
  assert.equal(hit.name, ks[0]);
  assert.equal(hit.removed, undefined);
  assert.ok(lookupPassive("projectile damage", now.nodes).length > 0);
  assert.deepEqual(lookupPassive("  ", now.nodes), []);
});
