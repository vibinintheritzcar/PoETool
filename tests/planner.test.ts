import { test } from "node:test";
import assert from "node:assert/strict";
import { deflateRawSync } from "node:zlib";
import { parseBuild } from "../src/build/pob.ts";
import { isPlannerFile, plannerFilesToXml, repairOrder, sharedName, stageLevel, stageTitle, type PlannerFile } from "../src/build/planner.ts";
import { readZip } from "../src/build/zip.ts";
import type { Tree } from "../src/build/compare.ts";

// Start 1 (Mercenary); 2-3-4 a line to a notable; 5 hangs off 4; 9 an ascendancy passive off its start 8.
const TREE: Tree = {
  "1": ["Start", "c", "", [], [2]],
  "2": ["Projectile Damage", "s", "", [], [1, 3]],
  "3": ["Projectile Damage", "s", "", [], [2, 4]],
  "4": ["Sniper", "n", "", [], [3, 5]],
  "5": ["Attribute", "a", "", [], [4]],
  "8": ["Tactician", "x", "Tactician", [], [9]],
  "9": ["Unleash Hell!", "n", "Tactician", [], [8]],
};
const IDS = { version: "1_0", passives: { projectiles1: 2, projectiles2: 3, sniper: 4, attributes1: 5, tactician_notable: 9 }, ascendancies: { Mercenary1: ["Mercenary", "Tactician"] as [string, string] } };
const GEMS = { SkillGemFragmentationRounds: "Fragmentation Rounds", SupportGemBrutalityTwo: "Brutality II", SkillGemHeraldOfIce: "Herald of Ice" };

const file = (name: string, passives: string[], extra: Partial<PlannerFile> = {}): { fileName: string; data: PlannerFile } => ({
  fileName: `${name}.build`,
  data: { name, author: "someone", link: "https://mobalytics.gg/poe-2/profile/someone/builds/x", ascendancy: "Mercenary1", passives: passives.map((id) => ({ id })), ...extra },
});

test("stage names lose the guide's name, even cut short, and give a level", () => {
  const names = ["lvl 40 - (1.0 Tactician/Gemling) Lightni", "Act 3 start Level 30~ - (1.0 Tactician/G", "Act 5 - 52-55 - (1.0 Tactician/Gemling)", "Act 2 (lvl 15 - (1.0 Tactician/Gemling)"];
  const guide = sharedName(names);
  assert.equal(guide, "1.0 Tactician/Gemling");
  assert.deepEqual(names.map((n) => stageTitle(n, guide)), ["lvl 40", "Act 3 start Level 30", "Act 5 - 52-55", "Act 2 lvl 15"]);
  assert.deepEqual(["lvl 40", "Act 3 start Level 30", "Act 5 - 52-55", "Act 2 lvl 15", "46 Respec Tree", "lvl 5-10"].map(stageLevel), [40, 30, 52, 15, 46, 5]);
});

test("passives listed before the one that leads to them wait for it; ascendancy starts count", () => {
  assert.deepEqual(repairOrder([2, 4, 3, 9, 5], TREE), { order: [2, 3, 4, 9, 5], ok: true });
});

test("build planner files become a guide: stages by level, passives, gems, gear, ascendancy", () => {
  const files = [
    file("lvl 10 - (My Guide) Frag", ["projectiles1", "projectiles2", "sniper", "attributes1", "tactician_notable", "attributes1"], {
      skills: [{ id: "Metadata/Items/Gems/SkillGemFragmentationRounds", support_skills: [{ id: "Metadata/Items/Gem/SupportGemBrutalityTwo" }] }],
      inventory_slots: [{ inventory_id: "Weapon1", additional_text: "Sturdy Crossbow\n1. Adds 1 to 20 Lightning Damage\n2. +1.01% to Critical Hit Chance", level_interval: [10, 100] }],
    }),
    file("lvl 2 - (My Guide) Frag", ["projectiles1", "nonsense_id"], { skills: [{ id: "Metadata/Items/Gems/SkillGemHeraldOfIce" }] }),
  ];
  const out = plannerFilesToXml(files, IDS, GEMS, TREE);
  assert.equal(out.unknown, 1);
  assert.equal(out.source, "https://mobalytics.gg/poe-2/profile/someone/builds/x");
  const b = parseBuild(out.xml);
  assert.equal(b.className, "Mercenary");
  assert.equal(b.ascendancy, "Tactician");
  assert.equal(b.ordered, true);
  assert.deepEqual(b.stages.map((s) => [s.title, s.level]), [["lvl 2", 2], ["lvl 10", 10]]);
  assert.deepEqual(b.stages[1].nodes, [2, 3, 4, 5, 9], "duplicates dropped");
  assert.deepEqual(b.stages[1].skills[0].gems.map((g) => [g.name, g.support]), [["Fragmentation Rounds", false], ["Brutality II", true]]);
  assert.equal(b.stages[1].gear[0].slot, "Weapon 1");
  assert.equal(b.stages[1].gear[0].item.name, "Sturdy Crossbow");
  assert.deepEqual(b.stages[1].gear[0].item.mods.map((m) => m.text), ["Adds 1 to 20 Lightning Damage", "+1.01% to Critical Hit Chance"]);
  assert.match(b.notes, /My Guide by someone/);
});

test("only build planner files are taken", () => {
  assert.equal(isPlannerFile(JSON.stringify({ ascendancy: "Mercenary1", passives: [] })), true);
  assert.equal(isPlannerFile('{"hello": 1}'), false);
  assert.throws(() => plannerFilesToXml([file("x", ["nothing_here"])], IDS, GEMS, TREE), /None of those passives/);
});

/** A zip with one stored and one deflated file, as a guide site's download would be. */
function zipOf(files: { name: string; text: string; deflate: boolean }[]): ArrayBuffer {
  const parts: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const f of files) {
    const raw = Buffer.from(f.text);
    const body = f.deflate ? deflateRawSync(raw) : raw;
    const name = Buffer.from(f.name);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(f.deflate ? 8 : 0, 8);
    local.writeUInt32LE(body.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    const dir = Buffer.alloc(46);
    dir.writeUInt32LE(0x02014b50, 0);
    dir.writeUInt16LE(f.deflate ? 8 : 0, 10);
    dir.writeUInt32LE(body.length, 20);
    dir.writeUInt32LE(raw.length, 24);
    dir.writeUInt16LE(name.length, 28);
    dir.writeUInt32LE(offset, 42);
    parts.push(local, name, body);
    central.push(dir, name);
    offset += 30 + name.length + body.length;
  }
  const cd = Buffer.concat(central);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(files.length, 8);
  end.writeUInt16LE(files.length, 10);
  end.writeUInt32LE(cd.length, 12);
  end.writeUInt32LE(offset, 16);
  const all = Buffer.concat([...parts, cd, end]);
  return all.buffer.slice(all.byteOffset, all.byteOffset + all.length) as ArrayBuffer;
}

test("a zip of build files is read, other files in it skipped", async () => {
  const zip = zipOf([
    { name: "lvl 2 - (G).build", text: '{"passives":[]}', deflate: false },
    { name: "Act 2 - (G).build", text: '{"passives":[{"id":"projectiles1"}]}'.repeat(1), deflate: true },
    { name: "readme.txt", text: "hi", deflate: true },
  ]);
  const entries = await readZip(zip, (n) => n.endsWith(".build"));
  assert.deepEqual(entries.map((e) => e.name), ["lvl 2 - (G).build", "Act 2 - (G).build"]);
  assert.equal(entries[1].text, '{"passives":[{"id":"projectiles1"}]}');
  await assert.rejects(readZip(new ArrayBuffer(10)), /isn't a zip/);
});
