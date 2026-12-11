import { test } from "node:test";
import assert from "node:assert/strict";

// The browser storage the AI code reads (key, model, character), kept in memory.
class MemoryStorage {
  private m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, String(v));
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}
Object.assign(globalThis, {
  localStorage: new MemoryStorage(),
  sessionStorage: new MemoryStorage(),
  window: { location: { origin: "https://poe2.ritzcar.dev" } },
});
localStorage.setItem("ec.ai.key", "test-key");

const { askJson, systemPrompt } = await import("../src/ai/agent.ts");
const { parseVerdict } = await import("../src/ai/verdict.ts");

function stubChat(replies: (string | null)[]) {
  const sent: { messages: { role: string; content: string }[]; tools?: unknown }[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init?: RequestInit) => {
    if (!String(url).includes("chat/completions")) return new Response("{}", { status: 404 });
    sent.push(JSON.parse(String(init?.body)));
    const content = replies.shift() ?? null;
    return Response.json({ choices: [{ message: { role: "assistant", content } }], usage: { cost: 0.001 } });
  }) as typeof fetch;
  return { sent, restore: () => (globalThis.fetch = realFetch) };
}

test("the no-tools system prompt doesn't ask the model to call tools", async () => {
  const withTools = await systemPrompt();
  const without = await systemPrompt({ tools: false });
  assert.match(withTools, /call a tool first/);
  assert.doesNotMatch(without, /call a tool|update_character|search_wiki/);
  assert.match(without, /no tools in this request/);
});

test("askJson asks once more when the first reply isn't JSON", async () => {
  const verdict = '{"verdict": "equip", "headline": "Wear it.", "reasons": ["Movement speed"]}';
  const chat = stubChat(["I'll check its current PoE2 stats first.", verdict]);
  try {
    const { value, cost } = await askJson("Judge this item", parseVerdict, "no verdict");
    assert.equal(value.verdict, "equip");
    assert.equal(chat.sent.length, 2);
    assert.equal(chat.sent[0].tools, undefined);
    assert.match(chat.sent[1].messages.at(-1)!.content, /only the JSON/);
    assert.ok(cost > 0.0019 && cost < 0.0021);
  } finally {
    chat.restore();
  }
});

test("askJson gives up with the failure message after two empty replies", async () => {
  const chat = stubChat([null, null]);
  try {
    await assert.rejects(askJson("Judge this item", parseVerdict, "no verdict"), /no verdict/);
    assert.equal(chat.sent.length, 2);
  } finally {
    chat.restore();
  }
});
