import { test } from "node:test";
import assert from "node:assert/strict";
import { parseVerdict } from "../src/ai/verdict.ts";
import { formatPrice, toAnswer } from "../src/data/prices.ts";
import { parseItemText } from "../src/items/parse.ts";
import { RARE_RING, UNIQUE_BOOTS, CURRENCY, MAGIC_WAND_ADVANCED } from "../src/items/samples.ts";
import { tradeQueryFor, tradeUrl } from "../src/items/trade.ts";

test("verdict: plain JSON", () => {
  assert.deepEqual(parseVerdict('{"verdict":"sell","headline":"Good life and res.","reasons":["T1 life","Two resists"]}'), {
    verdict: "sell",
    headline: "Good life and res.",
    reasons: ["T1 life", "Two resists"],
  });
});

test("verdict: JSON inside chatter and code fences, odd casing", () => {
  const v = parseVerdict('Sure!\n```json\n{"verdict": "Equip", "headline": "Upgrade.", "reasons": []}\n```');
  assert.equal(v?.verdict, "equip");
});

test("verdict: rejects unknown verdicts and non-JSON", () => {
  assert.equal(parseVerdict('{"verdict":"burn","headline":"x"}'), undefined);
  assert.equal(parseVerdict("I think you should keep it"), undefined);
});

test("trade query: unique by name and base, rare by base, currency by name", () => {
  assert.deepEqual(tradeQueryFor(parseItemText(UNIQUE_BOOTS)), { name: "Wanderlust", type: "Rawhide Boots" });
  assert.deepEqual(tradeQueryFor(parseItemText(RARE_RING)), { type: "Lazuli Ring" });
  assert.deepEqual(tradeQueryFor(parseItemText(CURRENCY)), { type: "Exalted Orb" });
  assert.deepEqual(tradeQueryFor(parseItemText(MAGIC_WAND_ADVANCED), "Withered Wand"), { type: "Withered Wand" });
});

test("trade url carries an encoded search", () => {
  const url = new URL(tradeUrl("Runes of Aldur", { name: "Wanderlust", type: "Rawhide Boots" }));
  assert.equal(url.pathname, "/trade2/search/poe2/Runes%20of%20Aldur");
  assert.deepEqual(JSON.parse(url.searchParams.get("q")!), {
    query: { status: { option: "online" }, name: "Wanderlust", type: "Rawhide Boots" },
  });
});

test("prices: divine and exalted, formatted the way players say it", () => {
  const list = { league: "L", updated: "", exalted: 500, prices: {} };
  const p = toAnswer("Thing", { v: 0.02, n: 3, cat: "Currency" }, list, true);
  assert.equal(p.exalted, 10);
  assert.equal(p.thin, true);
  assert.equal(p.lastLeague, true);
  assert.equal(formatPrice(p), "10 ex");
  assert.equal(formatPrice({ divine: 2.345, exalted: 1172 }), "2.3 div");
  assert.equal(formatPrice({ divine: 0.001, exalted: 0.5 }), "under 1 ex");
});
