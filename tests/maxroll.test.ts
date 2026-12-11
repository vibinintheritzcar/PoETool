import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { decodePobCode, parseBuild } from "../src/build/pob.ts";
import { ascendancyOf, encodePobCode, maxrollLink, plannerToXml, replayPassives, type Planner } from "../src/build/maxroll.ts";
import { guide, planner } from "../worker/maxroll.ts";

const tree = JSON.parse(readFileSync("public/data/tree.json", "utf8"));
const gemNames = JSON.parse(readFileSync("public/data/gem-ids.json", "utf8")).ids as Record<string, string>;
const ascNames = new Set((JSON.parse(readFileSync("public/data/ascendancies.json", "utf8")).ascendancies as { name: string }[]).map((a) => a.name));

test("maxroll links: planners and guide pages", () => {
  assert.deepEqual(maxrollLink("follow this https://maxroll.gg/poe2/planner/2c1df0yv#2"), { planner: "2c1df0yv" });
  assert.deepEqual(maxrollLink("https://maxroll.gg/poe2/build-guides/Boneshatter-Titan-Leveling-Guide"), { guide: "boneshatter-titan-leveling-guide" });
  assert.equal(maxrollLink("https://mobalytics.gg/poe-2/builds/slam-warrior"), undefined);
});

test("the game's ascendancy ids name real ascendancies", () => {
  assert.deepEqual(ascendancyOf("Warrior1"), { className: "Warrior", ascendancy: "Titan" });
  for (const id of ["Witch1", "Ranger1", "Sorceress3", "Druid2", "Monk3"]) assert.ok(ascNames.has(ascendancyOf(id).ascendancy!), id);
  assert.deepEqual(ascendancyOf("Witch9"), { className: "Witch" });
});

test("gem ids from maxroll find their names, under Gem/ or Gems/", () => {
  assert.equal(gemNames.SkillGemBoneshatter, "Boneshatter");
  assert.equal(gemNames.SupportGemConcentratedEffect, "Concentrated Area");
});

test("passive changes replay: adds, removes, weapon sets, and a point limit", () => {
  // Three real main-tree nodes from the Warrior's start, and a Titan node.
  const main = [3936, 46325, 33556];
  const titan = Number(Object.entries(tree.nodes).find(([, n]) => (n as string[])[2] === "Titan" && (n as string[])[1] === "n")![0]);
  const r = replayPassives([main[0], { add: [main[1], titan] }, main[2], { remove: [main[1]] }, { id: main[2], set: 2 }], tree.nodes);
  assert.deepEqual(r.nodes.sort(), [main[0], titan, main[2]].sort());
  assert.deepEqual(r.sets, { [main[2]]: 2 });
  const capped = replayPassives([main[0], titan, main[1], main[2]], tree.nodes, 2);
  assert.deepEqual(capped.nodes, [main[0], titan, main[1]], "ascendancy nodes don't count against the points");
});

test("a planner becomes a PoB build: act stages, gems, main skill", async () => {
  const gem = (id: string, level = 1) => ({ id, level, quality: 0 });
  const p: Planner = {
    id: "abc123",
    name: "Boneshatter Titan Leveling",
    profiles: [
      {
        name: "Campaign",
        ascendancy: "Warrior1",
        level: 90,
        passives: [3936, 46325, 33556, 55473, 43164, 5710, 58528, 45363, 53443, 59767, 20645, 64284, 27373, 53405, 26798, 9638, 39083, 16725],
        steps: [
          { name: "Act 1", groups: [[gem("Metadata/Items/Gem/SkillGemPlayerDefault2HMace")], [gem("Metadata/Items/Gems/SkillGemBoneshatter"), gem("Metadata/Items/Gems/SupportGemConcentratedEffect")]] },
          { name: "Act 2", groups: [[gem("Metadata/Items/Gems/SkillGemBoneshatter", 8), gem("Metadata/Items/Gems/SupportGemConcentratedEffect")]] },
        ],
      },
      { name: "Endgame", ascendancy: "Warrior1", passives: [3936, 46325], attributes: { "46325": 0 }, steps: [] },
    ],
  };
  const xml = plannerToXml(p, gemNames, tree.nodes, tree.version, "https://maxroll.gg/poe2/planner/abc123");
  const b = parseBuild(await decodePobCode(await encodePobCode(xml)));
  assert.equal(b.className, "Warrior");
  assert.equal(b.ascendancy, "Titan");
  assert.equal(b.mainSkill, "Boneshatter", "the skill the planner is named after");
  assert.deepEqual(b.stages.map((s) => s.title), ["Act 1", "Act 2", "Endgame"]);
  assert.equal(b.stages[0].nodes.length, 15 + 2, "Act 1 stops at the points for level 16 (15) plus two quest points");
  assert.equal(b.stages[1].nodes.length, 18);
  assert.deepEqual(b.stages[0].skills.map((g) => g.gems.map((x) => x.name)), [["Mace Strike"], ["Boneshatter", "Concentrated Area"]]);
  assert.equal(b.stages[0].skills[1].gems[1].support, true);
  assert.deepEqual(b.stages[2].attributes, { 46325: 1 }, "maxroll's 0 (Strength) is PoB's first attribute");
  assert.match(b.notes ?? "", /maxroll\.gg\/poe2\/planner\/abc123/);
});

test("the Worker trims a planner and reads a guide page", async () => {
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async (url: string) =>
      String(url).includes("planners.maxroll.gg")
        ? new Response(
            JSON.stringify({
              id: "abc123",
              name: "Test",
              data: JSON.stringify({
                profiles: [{ name: "Campaign", ascendancy: "Warrior1", passives: { active: 0, variants: [{ history: [1, { remove: [1] }, { add: [2, -3] }, { id: 2, set: 1 }, "x"], attributes: { "2": 1, bad: 5 } }] }, skills: { steps: [] } }],
              }),
            }),
            { headers: { "Content-Type": "application/json; charset=utf-8" } },
          )
        : new Response(
            '<meta property="og:title" content="Boneshatter Titan Build Guide - Maxroll.gg"/> <a href="https://maxroll.gg/poe2/planner/2c1df0yv">x</a> maxroll.gg/poe2/planner/tr2kv0hn maxroll.gg/poe2/planner/2c1df0yv',
          )) as typeof fetch;
    const p = await planner("abc123");
    assert.deepEqual(p!.profiles[0].passives, [1, { remove: [1] }, { add: [2] }, { id: 2, set: 1 }]);
    assert.deepEqual(p!.profiles[0].attributes, { "2": 1 });
    assert.deepEqual(await guide("boneshatter-titan-build-guide"), { title: "Boneshatter Titan Build Guide", planners: ["2c1df0yv", "tr2kv0hn"] });
  } finally {
    globalThis.fetch = realFetch;
  }
});
