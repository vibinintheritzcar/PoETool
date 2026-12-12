import assert from "node:assert/strict";
import { test } from "node:test";
import { prices } from "../worker/ninja.ts";
import { priceFor, toAnswer } from "../src/data/prices.ts";
import { worthText } from "../src/items/worth.ts";

for (const primary of ["exalted", "divine"]) {
  test(`exchange and stash prices reach Loot in the correct units when primary is ${primary}`, async (t) => {
    const exPerDiv = 36;
    const divineValue = primary === "exalted" ? exPerDiv : 1;
    const core = { primary, rates: primary === "exalted" ? { divine: 1 / exPerDiv } : { exalted: exPerDiv } };
    t.mock.method(globalThis, "fetch", async (url: string) => {
      const category = new URL(url).searchParams.get("type");
      if (category === "Currency") return Response.json({
        core, items: [{ id: "divine", name: "Divine Orb" }, { id: "exalted", name: "Exalted Orb" }],
        lines: [{ id: "divine", primaryValue: divineValue }, { id: "exalted", primaryValue: divineValue / exPerDiv }],
      });
      if (category === "UniqueWeapons") return Response.json({ core: { primary: "exalted" }, lines: [{ name: "Skysliver", primaryValue: 30 }] });
      return new Response(null, { status: 503 });
    });
    const list = await prices("League");
    const quote = (name: string) => toAnswer(name, list.prices[name], list, false);
    assert.equal(list.exalted, exPerDiv);
    assert.equal(quote("Divine Orb").divine, 1);
    assert.equal(quote("Exalted Orb").exalted, 1);
    assert.equal(worthText(quote("Divine Orb")), "Worth 36 ex");
    assert.equal(worthText(quote("Skysliver")), "Worth 30 ex");
  });
}

test("unpriced and unavailable currency feeds cannot produce a zero conversion", async (t) => {
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ core: { primary: "chaos", rates: {} }, items: [], lines: [] }));
  await assert.rejects(prices("League"), /conversion unavailable/);
  fetch.mock.mockImplementation(async () => new Response(null, { status: 503 }));
  await assert.rejects(prices("League"), /prices unavailable/);
});

test("a new price lookup can refresh and never borrows a missing item from another economy", async (t) => {
  let value = 1;
  t.mock.method(globalThis, "fetch", async (url: string) => {
    if (url.endsWith("/leagues")) return Response.json({ current: "New", last: "Old", standard: "Standard" });
    assert.equal(new URL(url, "https://example.org").searchParams.get("league"), "New");
    return Response.json({ league: "New", exalted: 10, prices: { Example: { v: value, cat: "Currency" } } });
  });
  assert.equal((await priceFor(["Example"]))[0].divine, 1);
  value = 3;
  assert.equal((await priceFor(["Example"]))[0].divine, 3);
  assert.deepEqual(await priceFor(["Missing"]), []);
});
