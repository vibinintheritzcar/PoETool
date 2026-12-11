import assert from "node:assert/strict";
import { test } from "node:test";
import { relevantCards } from "../src/ai/agent.ts";
import { runTool, setLastUserText } from "../src/ai/tools.ts";

test("cards only for the gems and items the answer mentions", () => {
  const cards = relevantCards("Go Titan with **Rolling Slam**. Prices: see below.", [
    { kind: "gem", name: "Rolling Slam", level: 1 },
    { kind: "gem", name: "Sunder", level: 1 },
    { kind: "gem", name: "Rolling Slam", level: 1 },
    { kind: "wiki", title: "Titan", url: "https://www.poe2wiki.net/wiki/Titan" },
  ]);
  assert.deepEqual(
    cards.map((c) => ("name" in c ? c.name : c.kind)),
    ["Rolling Slam", "wiki"],
    "Sunder was looked up but not mentioned; duplicates go",
  );
});

test("a guide-site link with no PoB code says where to find the code, and saves nothing", async () => {
  setLastUserText("I think I want to follow this build: https://mobalytics.gg/poe-2/builds/slam-warrior-leveling-build");
  const r = await runTool("follow_guide", "{}");
  assert.match(r.text, /nothing was saved/);
  assert.match(r.text, /Mobalytics/);
});

test("a maxroll guide link in the chat is read as a guide", async () => {
  const realFetch = globalThis.fetch;
  const asked: string[] = [];
  globalThis.fetch = (async (url: string) => {
    asked.push(String(url));
    return new Response("{}", { status: 404 });
  }) as typeof fetch;
  try {
    setLastUserText("follow this: https://maxroll.gg/poe2/build-guides/boneshatter-titan-leveling-guide please");
    const r = await runTool("follow_guide", "{}");
    assert.ok(asked.some((u) => u.includes("/api/maxroll/guide/boneshatter-titan-leveling-guide")), "it asked our Worker for that guide");
    assert.match(r.text, /Couldn't read that build.*Maxroll has no guide/);
  } finally {
    globalThis.fetch = realFetch;
  }
});
