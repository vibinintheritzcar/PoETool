import assert from "node:assert/strict";
import test from "node:test";
import { tradeUrl } from "../apps/web/src/data/trade.ts";

test("trade links search the base type, or a unique by name, in the chosen league", () => {
  const rare = new URL(tradeUrl({ type: "Ruby Ring" }, "Standard"));
  assert.equal(rare.origin + rare.pathname, "https://www.pathofexile.com/trade2/search/poe2/Standard");
  assert.deepEqual(JSON.parse(rare.searchParams.get("q")).query, { status: { option: "online" }, type: "Ruby Ring" });
  const unique = new URL(tradeUrl({ type: "Ornate Plate", name: "Kaom's Heart" }, "Hardcore Fate of the Vaal"));
  assert.equal(unique.pathname, "/trade2/search/poe2/Hardcore%20Fate%20of%20the%20Vaal");
  assert.equal(JSON.parse(unique.searchParams.get("q")).query.name, "Kaom's Heart");
  assert.match(tradeUrl({ type: "Ruby Ring" }, "  "), /\/poe2\/Standard\?/);
});
