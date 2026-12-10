import assert from "node:assert/strict";
import { test } from "node:test";
import { runTool } from "../src/ai/tools.ts";

test("wiki lookup misses identify the snapshot and ask the model to acknowledge uncertainty", async (t) => {
  const built = "2026-12-10";
  const fetch = t.mock.method(globalThis, "fetch", async () => Response.json({ built, pages: [] }));
  for (const [tool, args] of [
    ["search_wiki", { query: "Unknown mechanic" }],
    ["read_wiki", { title: "Missing page" }],
  ] as const) {
    const result = await runTool(tool, JSON.stringify(args));
    assert.match(result.text, /PoE2 wiki snapshot dated 2026-12-10/);
    assert.match(result.text, /say what you could not verify/);
    assert.doesNotMatch(result.text, /answer from what you know/);
  }
  assert.equal(fetch.mock.callCount(), 1, "the lookup date comes from the same cached index");
});
