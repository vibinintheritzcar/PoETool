import { test } from "node:test";
import assert from "node:assert/strict";
import { TABS, tabFromHash } from "../src/tabs.ts";

test("hash picks the matching tab", () => {
  assert.equal(tabFromHash("#/build"), "build");
  assert.equal(tabFromHash("#/ascendancies"), "ascendancies");
  assert.equal(tabFromHash("#/ascendancies/blood-mage"), "ascendancies");
  assert.equal(tabFromHash("#/plan"), "tonight");
  assert.equal(tabFromHash("#tonight"), "tonight");
});

test("unknown or empty hash falls back to Loot", () => {
  assert.equal(tabFromHash(""), "loot");
  assert.equal(tabFromHash("#/unknown"), "loot");
});

test("at most one part is next at a time", () => {
  assert.ok(TABS.filter((tab) => tab.status === "next").length <= 1);
});
