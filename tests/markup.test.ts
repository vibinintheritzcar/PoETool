import { test } from "node:test";
import assert from "node:assert/strict";
import { plainText, splitMarkup } from "../src/items/markup.ts";

test("keywords with and without shown text", () => {
  assert.deepEqual(splitMarkup("The explosion [Consume|Consumes] a [Fire] Infusion"), [
    { kind: "text", text: "The explosion " },
    { kind: "keyword", id: "Consume", text: "Consumes" },
    { kind: "text", text: " a " },
    { kind: "keyword", id: "Fire", text: "Fire" },
    { kind: "text", text: " Infusion" },
  ]);
});

test("rolled ranges are marked, other brackets are not", () => {
  assert.deepEqual(splitMarkup("+12(10-19) to maximum Life (implicit)"), [
    { kind: "text", text: "+12" },
    { kind: "range", text: "(10-19)" },
    { kind: "text", text: " to maximum Life (implicit)" },
  ]);
});

test("plain text drops the markup", () => {
  assert.equal(plainText("one of the five [DamageTypes|Damage Types]."), "one of the five Damage Types.");
});
