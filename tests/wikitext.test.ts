import { test } from "node:test";
import assert from "node:assert/strict";
// @ts-expect-error plain JS build helper
import { statLines, wikitextToText } from "../tools/data/wikitext.mjs";

test("prose: links, bold, refs, magic words and infoboxes", () => {
  const text = wikitextToText(
    "{{Keyword infobox|Spirit}}\n'''Spirit''' can be [[reservation|reserved]] for [[buff]]s<ref>Confirmed on Discord.</ref>.\n\n__TOC__\n\n==Mechanics==\nSee [[File:x.png|thumb]] [[Category:Stuff]] more.",
  );
  assert.equal(text, "Spirit can be reserved for buffs.\n\n## Mechanics\nSee more.");
});

test("inline templates keep their text; other templates go, nested too", () => {
  assert.equal(wikitextToText("* {{il|Gembloom Skull}}: +30 Spirit {{efn|note {{il|x}}}}"), "- Gembloom Skull: +30 Spirit");
  assert.equal(wikitextToText("Press {{key press|Space}} to {{c|mod|dodge}}."), "Press Space to dodge.");
});

test("tables become rows, with cell styles dropped", () => {
  const text = wikitextToText(
    '{| class="wikitable"\n! style="min-width: 175px;" | Area !! Objective !! Reward\n|-\n| [[Clearfell]] || Kill [[Beira of the Rotten Pack]] || +10% to Cold Resistance\n|}',
  );
  assert.equal(text, "Area | Objective | Reward\nClearfell | Kill Beira of the Rotten Pack | +10% to Cold Resistance");
});

test("stat text from data tables", () => {
  assert.deepEqual(statLines("(15-30)% increased Movement Speed&lt;br&gt;Dodge Roll avoids all [[Hit]]s<br>[[Overencumbered|Overencumbrance]] for 4s"), [
    "(15-30)% increased Movement Speed",
    "Dodge Roll avoids all Hits",
    "Overencumbrance for 4s",
  ]);
});

test("the app and the build script pick the same shard", async () => {
  // @ts-expect-error plain JS build helper
  const build = await import("../tools/data/wikitext.mjs");
  const { shardOf } = await import("../src/data/wikiSnapshot.ts");
  for (const t of ["Spirit", "Gemcrust Skull", "Act 1", "Ab Aeterno", "Überzeug"]) assert.equal(shardOf(t), build.shardOf(t));
});

test("search ranks the topic page above pages that mention it", async () => {
  const { queryTerms, scoreRow } = await import("../src/data/wikiSnapshot.ts");
  const rows: [string, number, string, string][] = [
    ["Spirit", 0, "Spirit is a resource that can be reserved to activate persistent buffs.", "spirit reservation persistent buff quest skull"],
    ["Spirit Walker", 0, "Spirit Walker is a Huntress ascendancy.", "ascendancy huntress"],
    ["Gemcrust Skull", 0, "A quest item that grants +40 Spirit.", "skull quest spirit lythara"],
    ["Fireball", 0, "Fireball is a skill.", "fire projectile"],
  ];
  const q = "how do I get more spirit";
  const ranked = rows.map((r) => [r[0], scoreRow(r, q, queryTerms(q))] as const).filter(([, s]) => s > 4).sort((a, b) => b[1] - a[1]);
  assert.equal(ranked[0][0], "Spirit");
  assert.ok(!ranked.some(([t]) => t === "Fireball"));
});

test("sections left empty (tables from queries) are dropped, parents too", () => {
  const text = wikitextToText("Intro text.\n\n==Levels==\n{{Skill table}}\n\n==Tips==\n===Early===\n{{gem table}}\n\n==Notes==\nUse it.");
  assert.equal(text, "Intro text.\n\n## Notes\nUse it.");
});
