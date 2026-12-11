// Maxroll planners that keep alternative builds side by side (versions), and stage levels that climb.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { currentStage, decodePobCode, guideVersions, parseBuild, pickVersion, stageForLevel, stagesIn, versionView } from "../src/build/pob.ts";
import { encodePobCode, plannerToXml, profilesAreAlternatives, rangeEnd, variantsAreAlternatives, type Planner } from "../src/build/maxroll.ts";
import { draftsFromBuild } from "../src/tree/import.ts";
import { planner } from "../worker/maxroll.ts";

const tree = JSON.parse(readFileSync("public/data/tree.json", "utf8"));
const gemNames = JSON.parse(readFileSync("public/data/gem-ids.json", "utf8")).ids as Record<string, string>;
const gem = (name: string) => ({ id: `Metadata/Items/Gems/${name}`, level: 1, quality: 0 });
const WARRIOR = [3936, 46325, 33556, 55473, 43164, 5710, 58528, 45363, 53443, 59767, 20645, 64284, 27373, 53405, 26798, 9638, 39083, 16725];
const read = async (p: Planner, title?: string) =>
  parseBuild(await decodePobCode(await encodePobCode(plannerToXml(p, gemNames, tree.nodes, tree.version, "https://maxroll.gg/x", new Set(), title))));

// Maxroll's Shield Wall Warbringer planner (m0ghn10i, 2026-12-11), trimmed: its three profiles, their
// steps' first gems, and the Endgame profile's two passive trees.
const shieldWall: Planner = {
  id: "m0ghn10i",
  name: "Warbringer guide 1.O",
  profiles: [
    { name: "Level 1-22", ascendancy: "Warrior2", level: 100, passives: WARRIOR.slice(0, 6), steps: [{ name: "Level 1-22", groups: [[gem("SkillGemRollingSlam"), gem("SupportGemBrink")]] }] },
    {
      name: "Shield Wall Campaign",
      ascendancy: "Warrior2",
      level: 100,
      passives: WARRIOR,
      steps: [
        { name: "Shield Wall Swap", groups: [[gem("SkillGemShieldWall"), gem("SupportGemMartialTempo")]] },
        { name: "Shield Wall Campaign", groups: [[gem("SkillGemShieldWall"), gem("SupportGemImpale")]] },
      ],
    },
    {
      name: "Endgame",
      ascendancy: "Warrior2",
      level: 100,
      passives: WARRIOR,
      variants: [
        { name: "Thrillsteel Endgame", passives: WARRIOR },
        { name: "Constricting Command Endgame", passives: WARRIOR.slice(0, 10) },
      ],
      active: 0,
      steps: [{ name: "Endgame", groups: [[gem("SkillGemShieldWall"), gem("SupportGemCloseCombat")]] }],
    },
  ],
};

test("Shield Wall: the profiles are stages that climb, the two endgame trees are versions", async () => {
  const b = await read(shieldWall, "Shield Wall Warbringer Build Guide");
  assert.deepEqual(
    b.stages.map((s) => [s.title, s.level, s.version]),
    [
      ["Level 1-22", 1, undefined],
      ["Shield Wall Swap", 22, undefined],
      ["Shield Wall Campaign", 23, undefined],
      ["Thrillsteel Endgame", 70, "Thrillsteel Endgame"],
      ["Constricting Command Endgame", 70, "Constricting Command Endgame"],
    ],
  );
  assert.deepEqual(guideVersions(b), ["Thrillsteel Endgame", "Constricting Command Endgame"]);
  assert.equal(pickVersion(b), "Thrillsteel Endgame", "the first when the title names neither");
  assert.equal(b.stages[4].nodes.length, 10, "each version has its own passives");
  assert.equal(b.stages[1].nodes.length, 18, "the swap stage gets the points up to level 23 (22 + 2 quest points)");
  assert.deepEqual(b.stages[1].skills[0].gems.map((g) => g.name), ["Shield Wall", "Rapid Attacks I"]);

  // The stage follows the level, within the version.
  assert.equal(stageForLevel(b, 5), 0, "a level 5 character is still on Level 1-22");
  assert.equal(stageForLevel(b, 22), 1);
  assert.equal(stageForLevel(b, 40), 2);
  assert.equal(stageForLevel(b, 80), 3);
  assert.equal(stageForLevel(b, 80, "Constricting Command Endgame"), 4);
  assert.deepEqual(stagesIn(b, "Thrillsteel Endgame"), [0, 1, 2, 3]);
  assert.equal(currentStage(b, { stage: 4 }, 80), 3, "a stage picked in another version is set aside");
  assert.equal(currentStage(b, { stage: 4, version: "Constricting Command Endgame" }, 10), 4);
  assert.equal(currentStage(b, { version: "Nope" }, 80), 3, "an unknown version falls back to the default");

  // The Tree tab's route reads one version's stages.
  assert.deepEqual(versionView(b, "Constricting Command Endgame").stages.map((s) => s.title), ["Level 1-22", "Shield Wall Swap", "Shield Wall Campaign", "Constricting Command Endgame"]);

  // See it on the tree: each version's stage is its own loadout.
  const names = draftsFromBuild(b, tree.nodes, "Guide").map((d) => d.name);
  assert.deepEqual(names.slice(3), ["Guide · Thrillsteel Endgame", "Guide · Constricting Command Endgame"]);
});

test("the guide's title picks the default version", async () => {
  const b = await read(shieldWall, "Constricting Command Warbringer");
  assert.equal(pickVersion(b), "Constricting Command Endgame");
});

test("neighbouring profiles for the same step of different builds are versions", async () => {
  // ZiggyD's Grenade Mercenary planner (m9y6e0gt), trimmed.
  const mapping = [{ name: "General Mapping", groups: [[gem("SkillGemBoneshatter")]] }];
  const p: Planner = {
    id: "m9y6e0gt",
    name: "ZiggyD's Beginner Grenade Mercenary",
    profiles: [
      {
        name: "Tactician Campaign",
        ascendancy: "Mercenary1",
        passives: [],
        steps: [
          { name: "Level 1 to 14 (Act 1)", groups: [] },
          { name: "Level 15 to 60", groups: [] },
        ],
      },
      { name: "Tactician Endgame", ascendancy: "Mercenary1", passives: [], steps: mapping },
      { name: "Witch Hunter", ascendancy: "Mercenary2", passives: [], steps: mapping },
      { name: "Gemling Legionnaire", ascendancy: "Mercenary3", passives: [], steps: mapping },
    ],
  };
  const b = await read(p, "Grenade Mercenary Leveling Guide - Gemling Legionnaire");
  assert.deepEqual(guideVersions(b), ["Tactician Endgame", "Witch Hunter", "Gemling Legionnaire"]);
  assert.equal(pickVersion(b), "Gemling Legionnaire");
  assert.deepEqual(stagesIn(b, "Witch Hunter").map((i) => b.stages[i].title), ["Level 1 to 14 (Act 1)", "Level 15 to 60", "Witch Hunter"]);

  const prof = (name: string, step = name) => ({ name, passives: [], steps: [{ name: step, groups: [] }] });
  assert.ok(profilesAreAlternatives(prof("Hybrid Voltaxic"), prof("Hybrid Phys")));
  assert.ok(profilesAreAlternatives(prof("Voltaxic", "Hybrid Voltaxic"), prof("Phys", "Hybrid Phys")));
  assert.ok(!profilesAreAlternatives(prof("Tactician Campaign"), prof("Tactician Endgame")), "a campaign and an endgame are steps");
  assert.ok(!profilesAreAlternatives(prof("Mapping"), prof("Endgame")));
  assert.ok(!profilesAreAlternatives(prof("Early Mapping", "Set 1"), prof("Endgame", "Set 1")), "maxroll's default step name says nothing");
  assert.ok(!profilesAreAlternatives(prof("Campaign Crossbow"), prof("Campaign Minions (level 52)")));
});

test("passive trees that are steps (a respec, red maps) stay one stage, as before", () => {
  const v = (profile: string, ...names: string[]) => ({ name: profile, passives: [], steps: [], variants: names.map((name) => ({ name, passives: [] })) });
  assert.ok(variantsAreAlternatives(v("Endgame", "Thrillsteel Endgame", "Constricting Command Endgame")));
  assert.ok(variantsAreAlternatives(v("Campaign", "Damage First", "Movement Speed Early")), "two ways to level");
  assert.ok(variantsAreAlternatives(v("Late Fire and Sand", "Late", "Min-Max")));
  assert.ok(!variantsAreAlternatives(v("Campaign", "Campaign", "Campaign respec")));
  assert.ok(!variantsAreAlternatives(v("Maps", "Maps", "Red Maps")));
  assert.ok(!variantsAreAlternatives(v("Flameblast/Oil Swap lv. 52", "Level 52 Swap", "Tree Continued")));
  assert.ok(!variantsAreAlternatives(v("Campaign", "Act 1", "Act 2", "Act 3")));
  assert.ok(!variantsAreAlternatives(v("Variant 1", "CAMPAIGN", "ACCURACY WEAPON", "DEFLECTION")));
});

test("stage levels climb: ranges end where the next starts, lower levels catch up", async () => {
  assert.equal(rangeEnd("Level 1-22"), 22);
  assert.equal(rangeEnd("Level 6 to 13"), 13);
  assert.equal(rangeEnd("22-35"), 35);
  assert.equal(rangeEnd("Act 5 - 6 Vaal Guards"), undefined);
  assert.equal(rangeEnd("Act 1"), undefined);
  // Havoc's campaigns (Arc Stormweaver, ir20u90w): "Act 1" after "Level 6 to 13", then "End of Campaign".
  const step = (name: string) => ({ name, groups: [] });
  const p: Planner = {
    id: "ir20u90w",
    name: "Havoc Arc Stormweaver",
    profiles: [
      {
        name: "Campaign",
        ascendancy: "Sorceress1",
        passives: [],
        steps: ["Level 2: Clearfell", "Level 3 to 5", "Level 6 to 13", "Act 1", "Act 2", "Act 5", "End of Campaign"].map(step),
      },
      { name: "Endgame", passives: [], steps: [step("Endgame")] },
      { name: "Aspirational", passives: [], steps: [step("Aspirational")] },
    ],
  };
  const b = await read(p);
  assert.deepEqual(
    b.stages.map((s) => s.level),
    [2, 3, 6, 13, 16, 50, 51, 70, undefined],
  );
  assert.deepEqual(guideVersions(b), [], "no alternatives, no Version switch");
});

test("a planner that starts over after an endgame tree keeps its own levels", async () => {
  // Goratha's Disciple of Varashta Plant planner (37dv0ueq): the first profile runs to the endgame, the next ones start over.
  const step = (name: string) => ({ name, groups: [] });
  const p: Planner = {
    id: "37dv0ueq",
    name: "Goratha's Plant Build",
    profiles: [
      { name: "Early Campaign", passives: [], steps: ["Early Campaign", "Mid Campaign", "T15 Maps", "CI Late Game Swap"].map(step) },
      { name: "Mid Campaign", passives: [], steps: [step("Mid Campaign")] },
    ],
  };
  assert.deepEqual((await read(p)).stages.map((s) => s.level), [1, 30, 82, 92, 30]);
});

test("a plain PoB build has no versions and reads as before", async () => {
  const xml = `<PathOfBuilding2><Build className="Warrior" level="30"/><Tree activeSpec="1"><Spec title="Level 1-22" nodes="1"/><Spec title="Endgame" nodes="2"/></Tree><Skills/></PathOfBuilding2>`;
  const b = parseBuild(xml);
  assert.deepEqual(guideVersions(b), []);
  assert.deepEqual(b.stages.map((s) => [s.level, s.version]), [[1, undefined], [70, undefined]]);
  assert.equal(currentStage(b, {}, 30), 0);
  assert.equal(currentStage(b, { stage: 1 }, 30), 1);
});

test("the Worker keeps every passive tree of a profile, and which one is active", async () => {
  const realFetch = globalThis.fetch;
  try {
    globalThis.fetch = (async () =>
      new Response(
        JSON.stringify({
          id: "m0ghn10i",
          name: "Warbringer guide 1.O",
          data: JSON.stringify({
            profiles: [
              {
                name: "Endgame",
                ascendancy: "Warrior2",
                passives: {
                  active: 1,
                  variants: [
                    { name: "Thrillsteel  Endgame", history: [1, 2], attributes: { "2": 0 } },
                    { name: "Constricting Command Endgame", history: [1, 3] },
                  ],
                },
                skills: { steps: [] },
              },
              { name: "Campaign", passives: { active: 0, variants: [{ name: "Campaign", history: [4] }] }, skills: { steps: [] } },
            ],
          }),
        }),
        { headers: { "Content-Type": "application/json" } },
      )) as typeof fetch;
    const p = await planner("m0ghn10i");
    const [endgame, campaign] = p!.profiles;
    assert.deepEqual(endgame.passives, [1, 3], "passives are the active tree's");
    assert.equal(endgame.active, 1);
    assert.deepEqual(
      endgame.variants?.map((v) => [v.name, v.passives, v.attributes]),
      [
        ["Thrillsteel Endgame", [1, 2], { "2": 0 }],
        ["Constricting Command Endgame", [1, 3], {}],
      ],
    );
    assert.equal(campaign.variants, undefined, "one tree: nothing extra");
  } finally {
    globalThis.fetch = realFetch;
  }
});
