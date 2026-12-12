import { test } from "node:test";
import assert from "node:assert/strict";
import { areaText, classOf, gameLoadout, gameNodes, gameTicks, readGameProgress } from "../src/build/gameProgress.ts";
import { addLoadout, showGuideStage, type TreeState } from "../src/tree/store.ts";
import type { Tree } from "../src/build/compare.ts";
import { getBuildState, setBuildState, toggleTick, type BuildState } from "../src/build/store.ts";

const TREE: Tree = {
  "2": ["Projectile Damage", "s", "", [], []],
  "4": ["Ricochet", "n", "", [], []],
  "9": ["Unleash Hell!", "n", "Tactician", [], []],
};
const IDS = { version: "1_0", passives: { projectiles18: 2, projectiles28_: 4, tactician1: 9 }, ascendancies: { Mercenary1: ["Mercenary", "Tactician"] as [string, string] } };

test("what the overlay sends is checked", () => {
  assert.equal(readGameProgress({ passives: [] }), undefined, "whose it is must be known");
  const p = readGameProgress({ name: "Brakka", class: "Mercenary", level: 9, passives: ["projectiles18", "<b>", 5], complete: true, area: "G1_8", areaLevel: 8 });
  assert.deepEqual(p?.passives, ["projectiles18"]);
  assert.equal(p?.complete, true);
});

test("the game's passive names become tree numbers, ascendancy apart", () => {
  assert.deepEqual(gameNodes(["projectiles18", "tactician1", "projectiles28_", "gone_in_1_0"], IDS, TREE), { nodes: [2, 4], ascNodes: [9], unknown: 1 });
});

test("the log ticks guide passives; a respec takes back only its own ticks", () => {
  let s = { ticks: ["gem:Frost Bomb", "node:7"] };
  const first = gameTicks(s, "Brakka", [2, 4], true)!;
  assert.deepEqual(first.ticks, ["gem:Frost Bomb", "node:7", "node:2", "node:4"]);
  s = { ...s, ...first };
  assert.equal(gameTicks(s, "Brakka", [2, 4], true), undefined, "nothing new");
  const respec = gameTicks(s, "Brakka", [2], true)!;
  assert.deepEqual(respec.ticks, ["gem:Frost Bomb", "node:7", "node:2"], "the hand tick (7) stays");
  const partial = gameTicks({ ...s, ...respec }, "Brakka", [4], false)!;
  assert.deepEqual(partial.ticks, ["gem:Frost Bomb", "node:7", "node:2", "node:4"], "without the whole tree nothing comes off");
});

test("a hand tick the log later sees survives a respec", () => {
  let s: BuildState = { ticks: ["node:2"] };
  s = { ...s, ...gameTicks(s, "Brakka", [2, 4], true)! };
  assert.deepEqual(s.game?.added, ["node:4"], "2 was the player's before the log saw it");
  s = { ...s, ...gameTicks(s, "Brakka", [], true)! };
  assert.deepEqual(s.ticks, ["node:2"], "a full respec takes back only the log's own tick");
});

test("switching characters takes the other character's log ticks off", () => {
  let s: BuildState = { ticks: ["node:7"] };
  s = { ...s, ...gameTicks(s, "Alpha", [2, 4], true)! };
  assert.deepEqual(s.ticks, ["node:7", "node:2", "node:4"]);
  s = { ...s, ...gameTicks(s, "Bravo", [9], false)! };
  assert.deepEqual(s.ticks, ["node:7", "node:9"], "Alpha's passives go even from a partial log; the hand tick stays");
  assert.deepEqual(s.game, { name: "Bravo", nodes: ["node:9"], added: ["node:9"] });
});

test("progress saved before `added` existed still respecs as before", () => {
  const s: BuildState = { ticks: ["node:7", "node:2", "node:4"], game: { name: "Brakka", nodes: ["node:2", "node:4"] } };
  assert.deepEqual(gameTicks(s, "Brakka", [2], true)!.ticks, ["node:7", "node:2"]);
});

test("ticking by hand makes a log-added passive the player's own", () => {
  const store = new Map<string, string>();
  Object.assign(globalThis, {
    localStorage: { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k) },
    window: { dispatchEvent: () => true },
  });
  setBuildState({ ticks: ["node:4"], game: { name: "Brakka", nodes: ["node:4"], added: ["node:4"] } });
  toggleTick("node:4");
  toggleTick("node:4");
  assert.deepEqual(getBuildState().game?.added, []);
  const after = gameTicks(getBuildState(), "Brakka", [], true)!;
  assert.deepEqual(after.ticks, ["node:4"]);
});

test("the game's tree becomes a loadout the guide is compared with", () => {
  assert.deepEqual(classOf("Tactician", IDS), { className: "Mercenary", ascendancy: "Tactician" });
  assert.deepEqual(classOf("Mercenary", IDS), { className: "Mercenary" });
  let t: TreeState = addLoadout({ loadouts: [], questPoints: 0 }, { name: "Planning", className: "Mercenary", nodes: [2] });
  const planning = t.activeId;
  t = gameLoadout(t, "Brakka", { className: "Mercenary" }, [2, 4], []);
  assert.equal(t.activeId, planning, "a tree of their own stays in front");
  const game = t.loadouts.find((l) => l.source === "Game log")!;
  assert.equal(game.name, "In game: Brakka");
  assert.equal(gameLoadout(t, "Brakka", { className: "Mercenary" }, [2, 4], []), t, "unchanged");
  const shown = showGuideStage(t, { name: "Guide", nodes: [2, 4, 5], ascNodes: [], className: "Mercenary" }, { className: "Mercenary" });
  assert.equal(shown.activeId, game.id, "the guide is compared with the game's tree");
});

test("area codes become a place", () => {
  assert.deepEqual(["G1_4", "G1_town", "G3_12", "G_Endgame_Town", "Conquerors_ForestCamp", undefined].map(areaText), ["Act 1", "Act 1 town", "Act 3", "Maps", undefined, undefined]);
});
