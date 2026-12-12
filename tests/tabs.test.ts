import { test } from "node:test";
import assert from "node:assert/strict";
import { TABS, tabFromHash, tabHash } from "../src/tabs.ts";

test("hash picks the matching tab", () => {
  assert.equal(tabFromHash("#/build"), "build");
  assert.equal(tabFromHash("#/ascendancies"), "ascendancies");
  assert.equal(tabFromHash("#/tree"), "tree");
  assert.equal(tabFromHash("#/ascendancies/blood-mage"), "ascendancies");
  assert.equal(tabFromHash("#/plan"), "tonight");
  // The Plan tab links to #/plan; #/tonight still opens it for old bookmarks.
  assert.equal(tabHash(TABS.find((t) => t.id === "tonight")!), "#/plan");
  assert.equal(tabFromHash(tabHash(TABS.find((t) => t.id === "tonight")!)), "tonight");
  assert.equal(tabFromHash("#tonight"), "tonight");
});

test("unknown or empty hash falls back to Build, the first tab", () => {
  assert.equal(tabFromHash(""), "build", "the site opens on Build");
  assert.equal(tabFromHash("#/unknown"), "build");
  assert.equal(TABS[0].id, "build", "Build is the first tab");
  assert.equal(tabFromHash("#/loot"), "loot");
});

test("at most one part is next at a time", () => {
  assert.ok(TABS.filter((tab) => tab.status === "next").length <= 1);
});
