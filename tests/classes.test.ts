import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { FALLBACK_CLASSES, matchClass } from "../src/character/classes.ts";
import { groupByClass, type AscendancyData } from "../src/ascendancies/data.ts";

test("the fallback class list matches the newest patch's ascendancies", () => {
  const data: AscendancyData = JSON.parse(readFileSync("public/data/ascendancies.json", "utf8"));
  const fromData = groupByClass(data.ascendancies).map((g) => ({ className: g.className, ascendancies: g.trees.map((t) => t.name) }));
  assert.deepEqual(FALLBACK_CLASSES, fromData);
});

test("what the chat wrote is matched to the lists", () => {
  assert.deepEqual(matchClass(FALLBACK_CLASSES, "witch", "infernalist"), { class: "Witch", ascendancy: "Infernalist", known: true });
  assert.deepEqual(matchClass(FALLBACK_CLASSES, undefined, "Deadeye"), { class: "Ranger", ascendancy: "Deadeye", known: true }, "the class from the ascendancy");
  assert.deepEqual(matchClass(FALLBACK_CLASSES, "Templar", undefined), { class: "Templar", ascendancy: undefined, known: false }, "an unknown class is kept as written");
  assert.deepEqual(matchClass(FALLBACK_CLASSES, undefined, undefined), { class: undefined, ascendancy: undefined, known: true });
});
