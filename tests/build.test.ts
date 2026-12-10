import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { diffStage, progressFromBuild, type Tree } from "../src/build/compare.ts";
import { decodePobCode, levelFromTitle, parseBuild, pobbId, stageForLevel } from "../src/build/pob.ts";
import { parsePobItem } from "../src/build/pobItem.ts";

// A guide in PoB's export format (as PathOfBuilding-PoE2 writes it): two stages, paired by title.
const GUIDE = `<?xml version="1.0" encoding="UTF-8"?>
<PathOfBuilding2>
  <Build level="90" className="Witch" ascendClassName="Infernalist" mainSocketGroup="1"/>
  <Tree activeSpec="2">
    <Spec title="Level 12" treeVersion="0_5" nodes="1,2,3"/>
    <Spec title="Endgame" treeVersion="0_5" nodes="1,2,3,4,5,6,9"/>
  </Tree>
  <Skills activeSkillSet="2">
    <SkillSet id="1" title="Level 12">
      <Skill enabled="true"><Gem nameSpec="Fireball" level="5" gemId="Metadata/Items/Gems/SkillGemFireball" enabled="true"/></Skill>
    </SkillSet>
    <SkillSet id="2" title="Endgame">
      <Skill enabled="true">
        <Gem nameSpec="Fireball" level="20" quality="20" gemId="Metadata/Items/Gems/SkillGemFireball" enabled="true"/>
        <Gem nameSpec="Fire Penetration" level="1" gemId="Metadata/Items/Gems/SupportGemFirePenetration" enabled="true"/>
      </Skill>
      <Skill enabled="false"><Gem nameSpec="Flame Wall" level="10" gemId="Metadata/Items/Gems/SkillGemFlameWall" enabled="true"/></Skill>
    </SkillSet>
  </Skills>
  <Items activeItemSet="1">
    <Item id="1">
Rarity: UNIQUE
Atziri's Disdain
Gold Circlet
Unique ID: abc
Item Level: 80
LevelReq: 65
Implicits: 1
+20% to Fire Resistance
{range:0.5}+(10-20) to maximum Energy Shield
{crafted}10% increased Spirit
    </Item>
    <ItemSet id="1" title="Endgame"><Slot name="Helmet" itemId="1"/><Slot name="Weapon 1 Swap" itemId="1"/></ItemSet>
  </Items>
  <Notes>^7Level the &amp; cast &lt;Fireball&gt;.</Notes>
</PathOfBuilding2>`;

const encode = (xml: string) => deflateSync(Buffer.from(xml)).toString("base64").replace(/\+/g, "-").replace(/\//g, "_");

// 1 is the class start; 2-3-4 a line to a notable; 5-6 a line to a keystone; 9 an ascendancy notable.
const TREE: Tree = {
  "1": ["Witch", "c", "", [], [2, 5]],
  "2": ["Small", "s", "", ["+5 Int"], [1, 3]],
  "3": ["Small", "s", "", ["+5 Int"], [2, 4]],
  "4": ["Burning Mind", "n", "", ["20% increased Fire Damage"], [3]],
  "5": ["Small", "s", "", [], [1, 6]],
  "6": ["Eldritch Battery", "k", "", ["Energy Shield protects Mana"], [5]],
  "9": ["Pyromantic Pact", "n", "Infernalist", ["Infernal Flame"], []],
};

test("PoB codes decode, and pobb.in links are recognised", async () => {
  assert.equal(await decodePobCode(encode(GUIDE)), GUIDE);
  await assert.rejects(decodePobCode("hello there"), /doesn't look like/);
  assert.equal(pobbId("https://pobb.in/dArRc64TCxWo"), "dArRc64TCxWo");
  assert.equal(pobbId("pobb.in/abcdEFGH12/raw"), "abcdEFGH12");
  assert.equal(pobbId("https://example.com/abcdEFGH12"), undefined);
});

test("a guide: class, stages paired by title, main skill, gear and notes", () => {
  const b = parseBuild(GUIDE);
  assert.equal(b.className, "Witch");
  assert.equal(b.ascendancy, "Infernalist");
  assert.equal(b.activeStage, 1);
  assert.deepEqual(
    b.stages.map((s) => [s.title, s.level, s.nodes.length]),
    [
      ["Level 12", 12, 3],
      ["Endgame", 70, 7],
    ],
  );
  assert.deepEqual(b.stages[0].skills[0].gems.map((g) => g.name), ["Fireball"]);
  assert.deepEqual(
    b.stages[1].skills[0].gems.map((g) => [g.name, g.level, g.support]),
    [
      ["Fireball", 20, false],
      ["Fire Penetration", 1, true],
    ],
  );
  assert.equal(b.mainSkill, "Fireball");
  // Swap slots are left out; one item set serves both stages.
  assert.deepEqual(b.stages[0].gear.map((g) => g.slot), ["Helmet"]);
  assert.equal(b.notes, "Level the & cast <Fireball>.");
});

test("PoB item text: implicits, tags, requirements", () => {
  const item = parsePobItem("Rarity: UNIQUE\nAtziri's Disdain\nGold Circlet\nItem Level: 80\nLevelReq: 65\nImplicits: 1\n+20% to Fire Resistance\n{range:0.5}+(10-20) to maximum Energy Shield\n{crafted}10% increased Spirit");
  assert.equal(item.rarity, "Unique");
  assert.equal(item.baseType, "Gold Circlet");
  assert.equal(item.requirements.level, 65);
  assert.deepEqual(
    item.mods.map((m) => [m.kind, m.text]),
    [
      ["implicit", "+20% to Fire Resistance"],
      ["explicit", "+(10-20) to maximum Energy Shield"],
      ["crafted", "10% increased Spirit"],
    ],
  );
});

test("stage titles give a level; the stage follows the character's level", () => {
  assert.equal(levelFromTitle("Level 30"), 30);
  assert.equal(levelFromTitle("lvl 45 - 60"), 45);
  assert.equal(levelFromTitle("Starter low budget (niveau 85)"), 85);
  assert.equal(levelFromTitle("Act 3"), 29);
  assert.equal(levelFromTitle("A6 Finish"), 55);
  assert.equal(levelFromTitle("Campaign Start - Twister"), 1);
  assert.equal(levelFromTitle("Campaign Progression - Hollow Palm"), 30);
  assert.equal(levelFromTitle("Late Campaign - Hollow Palm"), 45);
  assert.equal(levelFromTitle("Early Atlas"), 68);
  assert.equal(levelFromTitle("Atlas Progression"), 75);
  assert.equal(levelFromTitle("Endgame (T15 maps)"), 82);
  assert.equal(levelFromTitle("Early Endgame"), 85);
  assert.equal(levelFromTitle("Late Endgame"), 92);
  assert.equal(levelFromTitle("Default"), undefined);
  const b = parseBuild(GUIDE);
  assert.equal(stageForLevel(b, 20), 0);
  assert.equal(stageForLevel(b, 80), 1);
  assert.equal(stageForLevel(b, undefined), 1);
});

test("what's left: missing gems, nearest passives first, with their paths", () => {
  const b = parseBuild(GUIDE);
  const d = diffStage(b.stages[1], { nodes: new Set([1, 2]), gems: new Set(["fireball"]) }, TREE);
  assert.deepEqual(d.missingGems.map((g) => g.name), ["Fire Penetration"]);
  assert.deepEqual(
    d.nextPassives.map((p) => [p.name, p.points, p.path]),
    [
      ["Burning Mind", 2, [3, 4]],
      ["Eldritch Battery", 2, [5, 6]],
    ],
  );
  assert.deepEqual(d.ascendancy.map((p) => p.name), ["Pyromantic Pact"]);
  assert.equal(d.pointsLeft, 4);
  // Comparing a build with itself leaves nothing to do.
  const same = diffStage(b.stages[1], progressFromBuild(b), TREE);
  assert.equal(same.missingGems.length, 0);
  assert.equal(same.pointsLeft, 0);
});
