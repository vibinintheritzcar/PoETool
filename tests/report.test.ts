import { test } from "node:test";
import assert from "node:assert/strict";
import { report, toIssue } from "../worker/report.ts";

test("a report becomes an issue with the player's text fenced", () => {
  const issue = toIssue({
    what: "Price shows 0 ex for @someone's Mirror\n```\n# heading ![img](http://x)",
    doing: "Pasting a Mirror of Kalandra",
    contact: "exile#1234",
    context: { Tab: "loot", Browser: "Chrome 140" },
  });
  assert.ok(!("error" in issue));
  if ("error" in issue) return;
  assert.equal(issue.title, "Player report: Price shows 0 ex for someone's Mirror");
  // Inside a code block nothing renders: no mention, heading or image.
  assert.match(issue.body, /```text\nPrice shows 0 ex for @someone's Mirror\nʼʼʼ\n# heading/);
  assert.ok(!issue.body.includes("\n```\n# heading"), "the player can't close the fence");
  assert.match(issue.body, /### What they were doing/);
  assert.match(issue.body, /\*\*Tab\*\*\n```text\nloot\n```/);
});

test("too short, bot-filled or malformed reports are refused", () => {
  assert.deepEqual(toIssue({ what: "bad" }), { error: "too-short" });
  assert.deepEqual(toIssue({ what: "Something broke here", website: "spam.example" }), { error: "bad-report" });
  assert.deepEqual(toIssue(null as never), { error: "bad-report" });
});

test("the report route posts to GitHub only from the app itself", async () => {
  const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status });
  const req = (origin: string | null) =>
    new Request("https://poe2.ritzcar.dev/api/report", {
      method: "POST",
      headers: origin ? { Origin: origin } : {},
      body: JSON.stringify({ what: "The overlay window opened empty" }),
    });
  assert.equal((await report(req("https://evil.example"), { GITHUB_TOKEN: "t" }, json)).status, 403);
  assert.equal((await report(req(null), { GITHUB_TOKEN: "t" }, json)).status, 403);
  assert.equal((await report(req("https://poe2.ritzcar.dev"), {}, json)).status, 503);

  const sent: { url: string; body: { title: string; labels?: string[] } }[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify({ number: 101, html_url: "https://github.com/x/y/issues/101" }), { status: 201 });
  }) as typeof fetch;
  try {
    const res = await report(req("https://poe2.ritzcar.dev"), { GITHUB_TOKEN: "t", REPORT_REPO: "x/y" }, json);
    assert.equal(res.status, 201);
    assert.deepEqual(await res.json(), { number: 101, url: "https://github.com/x/y/issues/101" });
    assert.equal(sent[0].url, "https://api.github.com/repos/x/y/issues");
    assert.deepEqual(sent[0].body.labels, ["player-report"]);
  } finally {
    globalThis.fetch = realFetch;
  }
});
