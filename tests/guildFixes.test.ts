import assert from "node:assert/strict";
import { test } from "node:test";
import { activeLoadout, addLoadout, followCharacter, GUIDE_SOURCE, patchLoadout, showGuideStage, type TreeState } from "../src/tree/store.ts";

const empty = (): TreeState => ({ loadouts: [], questPoints: 24 });

test("an empty loadout follows the character's class until the player picks one", () => {
  let s = addLoadout(empty(), { name: "My tree", className: "Sorceress" });
  s = followCharacter(s, { className: "Warrior" });
  assert.equal(activeLoadout(s)!.className, "Warrior", "a new Warrior starts in the Warrior's corner");
  assert.equal(followCharacter(s, { className: "Warrior" }), s, "nothing to change");

  const withPassives = patchLoadout(s, activeLoadout(s)!.id, { nodes: [10] });
  assert.equal(activeLoadout(followCharacter(withPassives, { className: "Ranger" }))!.className, "Warrior", "taken passives stay");

  const picked = patchLoadout(s, activeLoadout(s)!.id, { className: "Monk", pickedClass: true });
  assert.equal(activeLoadout(followCharacter(picked, { className: "Warrior" }))!.className, "Monk", "a class picked by hand stays");
  assert.equal(followCharacter(s, {}), s, "no class on the character: leave it");
});

test("See it on the tree: the guide stage is compared with the player's tree", () => {
  const stage = { name: "Guide · Act 2", className: "Warrior", ascendancy: "Titan", nodes: [1, 2, 3], ascNodes: [] };
  let s = showGuideStage(empty(), stage, { className: "Warrior" });
  const mine = activeLoadout(s)!;
  assert.equal(mine.name, "My tree");
  assert.equal(mine.className, "Warrior");
  const guide = s.loadouts.find((l) => l.id === s.compareId)!;
  assert.equal(guide.source, GUIDE_SOURCE);
  assert.deepEqual(guide.nodes, [1, 2, 3]);

  // Again with more passives: the same guide loadout is refreshed, not a second one.
  s = showGuideStage(s, { ...stage, nodes: [1, 2, 3, 4] }, { className: "Warrior" });
  assert.equal(s.loadouts.length, 2);
  assert.deepEqual(s.loadouts.find((l) => l.id === s.compareId)!.nodes, [1, 2, 3, 4]);
  assert.equal(s.activeId, mine.id, "the player's own tree stays active");
});

test("unticking a passive takes back the points its tick added", async () => {
  const map = new Map<string, string>();
  (globalThis as { localStorage?: unknown }).localStorage = { getItem: (k: string) => map.get(k) ?? null, setItem: (k: string, v: string) => void map.set(k, v) };
  (globalThis as { window?: unknown }).window = { dispatchEvent: () => true };
  const { getBuildState, tickPassive, untickPassive } = await import("../src/build/store.ts");
  tickPassive(5, [1, 2, 5]);
  tickPassive(7, [1, 2, 6, 7]);
  assert.deepEqual(getBuildState().ticks.sort(), ["node:1", "node:2", "node:5", "node:6", "node:7"]);
  untickPassive(7);
  assert.deepEqual(getBuildState().ticks.sort(), ["node:1", "node:2", "node:5"], "the shared path stays for the other tick");
  untickPassive(5);
  assert.deepEqual(getBuildState().ticks, []);
});
