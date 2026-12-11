import { test } from "node:test";
import assert from "node:assert/strict";
import { groupModels, type ModelInfo } from "../src/ai/openrouter.ts";
import { parseVerdict } from "../src/ai/verdict.ts";
import { formatPrice, leagueOptions, resolvePriceLeague, toAnswer } from "../src/data/prices.ts";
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

test("league selection: honours valid choice, falls back cleanly", () => {
  const leagues = {
    current: "Dawn of the Hunt",
    last: "Runes of Aldur",
    standard: "Standard",
    all: [
      { name: "Dawn of the Hunt" },
      { name: "Hardcore Dawn of the Hunt", hardcore: true },
      { name: "Runes of Aldur", last: true },
      { name: "Standard" },
    ],
  };
  assert.equal(leagueOptions(leagues).length, 4);
  assert.deepEqual(resolvePriceLeague(leagues, undefined), { league: "Dawn of the Hunt", lastLeague: false });
  assert.deepEqual(resolvePriceLeague(leagues, "Hardcore Dawn of the Hunt"), { league: "Hardcore Dawn of the Hunt", lastLeague: false });
  // A stale choice pointing to an ended last league auto-upgrades to the newly live challenge league.
  assert.deepEqual(resolvePriceLeague(leagues, "Runes of Aldur"), { league: "Dawn of the Hunt", lastLeague: false });
  assert.deepEqual(resolvePriceLeague(leagues, "Standard"), { league: "Standard", lastLeague: false });
  assert.deepEqual(resolvePriceLeague(leagues, "Nonexistent League"), { league: "Dawn of the Hunt", lastLeague: false });
  // Between leagues (no current): defaults to last league.
  const between = { last: "Runes of Aldur", standard: "Standard" };
  assert.deepEqual(resolvePriceLeague(between, undefined), { league: "Runes of Aldur", lastLeague: true });
  assert.deepEqual(resolvePriceLeague(between, "Standard"), { league: "Standard", lastLeague: false });
});

test("groupModels curates 5 free, fast paid, and 2 premium models while filtering noisy variants", () => {
  const sample: ModelInfo[] = [
    { id: "anthropic/claude-opus-5.5", name: "Claude Opus 5.5", inPrice: 4, outPrice: 20, images: true },
    { id: "anthropic/claude-sonnet-5.5", name: "Claude Sonnet 5.5", inPrice: 2, outPrice: 10, images: true },
    { id: "anthropic/claude-opus-5.5:batch", name: "Claude Opus 5.5 (batch)", inPrice: 2, outPrice: 10, images: true },
    { id: "deepseek/deepseek-v4.1-flash-1017", name: "DeepSeek V4.1 Flash", inPrice: 0.04, outPrice: 0.25, images: true },
    { id: "meta/muse-spark-1.3-contributor", name: "Muse Spark 1.3 Contributor", inPrice: 0.1, outPrice: 0.2, images: true },
    { id: "tencent/hy4-flash", name: "Tencent Hy4 Flash", inPrice: 0.07, outPrice: 0.28, images: true },
    { id: "z-ai/glm-5.3-flash", name: "GLM 5.3 Flash", inPrice: 0.1, outPrice: 0.34, images: true },
    { id: "meta/muse-ember-1.1:free", name: "Muse Ember Free", inPrice: 0, outPrice: 0, images: true, free: true, limitedFree: false },
    { id: "google/gemini-promo", name: "Gemini Promo", inPrice: 0, outPrice: 0, images: true, free: true, limitedFree: true },
    { id: "openrouter/free", name: "Free Router", inPrice: 0, outPrice: 0, images: true, free: true, limitedFree: false },
  ];
  const { free, paid, premium } = groupModels(sample);
  assert.deepEqual(
    free.map((m) => m.id),
    ["google/gemini-promo", "meta/muse-ember-1.1:free"],
  );
  assert.deepEqual(
    paid.map((m) => m.id),
    ["deepseek/deepseek-v4.1-flash-1017", "meta/muse-spark-1.3-contributor", "tencent/hy4-flash", "z-ai/glm-5.3-flash"],
  );
  assert.deepEqual(
    premium.map((m) => m.id),
    ["anthropic/claude-sonnet-5.5", "anthropic/claude-opus-5.5"],
  );
});

test("the Loot price line says what one is worth and what the stack comes to", async () => {
  const { stackSize, worthText } = await import("../src/items/worth.ts");
  assert.equal(stackSize("Item Class: Stackable Currency\nRarity: Currency\nChaos Orb\n--------\nStack Size: 7/20\n"), 7);
  assert.equal(stackSize("Stack Size: 1/20"), undefined);
  assert.equal(stackSize("Rarity: Rare\nGale Stinger"), undefined);
  const chaos = { name: "Chaos Orb", divine: 0.19, exalted: 102, league: "L", lastLeague: false } as never;
  assert.equal(worthText(chaos), "Worth 102 ex");
  assert.equal(worthText(chaos, 7), "Worth 102 ex each · your 7 ≈ 1.3 div");
  const ex = { name: "Exalted Orb", divine: 0.002, exalted: 1, league: "L", lastLeague: false } as never;
  assert.equal(worthText(ex, 12), "1 ex each: prices are counted in Exalted Orbs");
});
