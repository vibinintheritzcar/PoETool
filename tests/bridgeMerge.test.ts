import assert from "node:assert/strict";
import { test } from "node:test";
import { companionHashFor, companionTabFromHash, isCompanionHash } from "../src/ui/companionRoute.ts";
import { mergeStamped, stampLocal, unionLoadouts, UNTRACKED } from "../src/sync/merge.ts";

test("a window's fields are stamped when they change, and only then", () => {
  const first = stampLocal({ c: { level: 10 }, t: { loadouts: [] } }, undefined, 1000);
  assert.deepEqual(first.stamped.ts, { c: UNTRACKED, t: UNTRACKED }, "never seen before: older than anything stamped");

  const same = stampLocal({ c: { level: 10 }, t: { loadouts: [] } }, first.tracked, 2000);
  assert.deepEqual(same.stamped.ts, { c: UNTRACKED, t: UNTRACKED });

  const changed = stampLocal({ c: { level: 11 } }, same.tracked, 3000);
  assert.equal(changed.stamped.ts.c, 3000);
  assert.equal(changed.stamped.ts.t, 3000, "going away is a change too");
  assert.equal("t" in changed.stamped.state, false);
});

test("the newer field wins either way, and ties keep the bridge's", () => {
  const local = { state: { c: { level: 30 }, t: "my tree" }, ts: { c: 500, t: 100 } };
  const remote = { state: { c: { level: 20 }, t: "their tree", h: ["hi"] }, ts: { c: 400, t: 200, h: 300 } };
  const r = mergeStamped(local, remote);
  assert.deepEqual(r.merged.state, { c: { level: 30 }, t: "their tree", h: ["hi"] });
  assert.deepEqual(r.take.sort(), ["h", "t"]);
  assert.equal(r.push, true);

  const tie = mergeStamped({ state: { l: "A" }, ts: { l: 5 } }, { state: { l: "A" }, ts: { l: 5 } });
  assert.deepEqual(tie, { merged: { state: { l: "A" }, ts: { l: 5 } }, take: [], push: false });
});

test("a tab closed for a week doesn't overwrite what changed since, and its own newer edits go out", () => {
  // The bridge has the companion's tree from Monday; the tab edited its character on Tuesday.
  const remote = { state: { t: "companion tree", c: { level: 40 } }, ts: { t: 1_000, c: 900 } };
  const local = { state: { t: "old tab tree", c: { level: 41 } }, ts: { t: 500, c: 2_000 } };
  const r = mergeStamped(local, remote);
  assert.equal(r.merged.state.t, "companion tree");
  assert.deepEqual(r.merged.state.c, { level: 41 });
  assert.deepEqual(r.take, ["t"]);
  assert.equal(r.push, true);
});

test("an empty new window takes everything; a cleared field clears elsewhere", () => {
  const fresh = stampLocal({}, undefined, 10).stamped;
  const remote = { state: { c: { level: 5 }, b: { ticks: [] } }, ts: { c: 7, b: 8 } };
  const r = mergeStamped(fresh, remote);
  assert.deepEqual(r.take.sort(), ["b", "c"]);
  assert.equal(r.push, false);

  const cleared = mergeStamped({ state: {}, ts: { h: 50 } }, { state: { h: ["old"] }, ts: { h: 20 } });
  assert.equal("h" in cleared.merged.state, false);
  assert.equal(cleared.push, true);

  const clearedThere = mergeStamped({ state: { h: ["mine"] }, ts: { h: 20 } }, { state: {}, ts: { h: 50 } });
  assert.deepEqual(clearedThere.take, ["h"]);
  assert.equal("h" in clearedThere.merged.state, false);
});

test("state from an older overlay (no times) loses to anything this window has", () => {
  const r = mergeStamped({ state: { c: { level: 2 } }, ts: { c: UNTRACKED } }, { state: { c: { level: 1 }, l: "Standard" }, ts: {} });
  assert.deepEqual(r.merged.state, { c: { level: 2 }, l: "Standard" });
  assert.deepEqual(r.take, ["l"]);
  assert.equal(r.push, true);
});

test("joining for the first time keeps this window's own loadouts too", () => {
  const remote = { loadouts: [{ id: "a", updated: "2026-12-10" }, { id: "b", updated: "2026-12-01" }], activeId: "a" };
  const local = { loadouts: [{ id: "b", updated: "2026-12-05" }, { id: "c", updated: "2026-11-01" }], activeId: "c" };
  const u = unionLoadouts(remote, local);
  assert.deepEqual(
    u.loadouts.map((l) => `${l.id}@${l.updated}`),
    ["a@2026-12-10", "b@2026-12-05", "c@2026-11-01"],
  );
  assert.equal(u.activeId, "a");
});

test("the companion window's routes, and links that stay in it", () => {
  assert.equal(isCompanionHash("#/companion"), true);
  assert.equal(isCompanionHash("#/companion/tree"), true);
  assert.equal(isCompanionHash("#/companionship"), false);
  assert.equal(isCompanionHash("#/loot"), false);
  assert.equal(companionTabFromHash("#/companion"), "chat");
  assert.equal(companionTabFromHash("#/companion/loot"), "loot");
  assert.equal(companionHashFor("#/tree"), "#/companion/tree");
  assert.equal(companionHashFor("#/build"), "#/companion/build");
  assert.equal(companionHashFor("#/plan"), undefined);
});

test("a first edit after tracking began has its actual edit time", () => {
  const before = stampLocal({}, undefined, 5).tracked;
  assert.equal(stampLocal({ b: "new guide" }, before, 20).stamped.ts.b, 20);
});
