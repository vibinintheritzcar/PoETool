import assert from "node:assert/strict";
import test from "node:test";
import { readSuggestions } from "../apps/web/src/ai/advice.ts";
import { buildBrief, systemPrompt } from "../apps/web/src/ai/brief.ts";

const step = (id, title, headline) => ({
  id,
  kind: "gem",
  title,
  why: "",
  parts: [{ qty: 1, name: "Martial Tempo", lines: ["Support for Boneshatter"] }],
  effects: {},
  headline,
  source: "engine",
});
const ranked = [
  step("rank-gem-a", "Add Martial Tempo to Boneshatter", "+18% damage"),
  step("rank-fix-fire", "Get fire resistance", "fire resistance capped"),
];
const character = {
  id: "c",
  name: "Me",
  className: "Warrior",
  ascendancy: "Titan",
  level: 40,
  mainSkill: "Boneshatter",
  stats: {},
  skills: [],
  gear: [],
};
const ctx = {
  pointsUsed: 40,
  taken: [],
  notables: [{ name: "Secret Notable", cost: 3, stats: ["+10 life"] }],
  keystones: [],
  supports: ["Secret Support"],
  mainSkill: "Boneshatter",
};

test("the AI brief lists PoB's ranked steps, and the options only when asked to suggest (D30)", () => {
  const explain = buildBrief({ character, target: null, problems: [], realDiff: null, ctx, tree: null, ranked, suggest: false });
  assert.match(explain, /1\. Add Martial Tempo to Boneshatter\. Measured: \+18% damage\./);
  assert.match(explain, /2\. Get fire resistance/);
  assert.doesNotMatch(explain, /Secret Notable|Secret Support/);
  const suggest = buildBrief({ character, target: null, problems: [], realDiff: null, ctx, tree: null, ranked, suggest: true });
  assert.match(suggest, /Secret Notable/);
  assert.match(systemPrompt(false), /"steps": always \[\]/);
  assert.match(systemPrompt(true), /kind "gem"/);
});

test("the model's order maps to ranked steps; unknown or repeated numbers are dropped", () => {
  const r = readSuggestions(
    {
      answer: "Fix fire first.",
      order: [
        { step: 2, why: "You take a lot of fire damage." },
        { step: 9, why: "Not a step." },
        { step: 2, why: "Again." },
        { step: 1, why: "Then damage." },
      ],
      steps: [],
    },
    ranked,
  );
  assert.deepEqual(
    r.explained.map((e) => [e.stepId, e.why]),
    [
      ["rank-fix-fire", "You take a lot of fire damage."],
      ["rank-gem-a", "Then damage."],
    ],
  );
  assert.throws(() => readSuggestions({ answer: "", order: [], steps: [] }, ranked));
});

test("a general game question is marked as general and needs no ranked step", () => {
  const r = readSuggestions(
    { topic: "general", answer: "Farm low-tier maps until your resistances are capped.", order: [], steps: [] },
    ranked,
  );
  assert.equal(r.general, true);
  assert.equal(r.explained.length, 0);
  assert.equal(readSuggestions({ topic: "build", answer: "Fix fire.", order: [], steps: [] }, ranked).general, false);
  assert.match(systemPrompt(false), /where to farm/);
});
