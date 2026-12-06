import assert from "node:assert/strict";
import test from "node:test";
import { chatJson } from "../apps/web/src/ai/openrouter.ts";

const key = "sk-or-local-fixture";
const request = {
  key,
  model: "openrouter/free",
  structured: true,
  free: true,
  messages: [{ role: "user", content: `I accidentally pasted ${key}` }],
  schema: {},
};

test("OpenRouter receives the key only in the authorization header", async (t) => {
  t.mock.method(globalThis, "fetch", async (url, init) => {
    assert.equal(url, "https://openrouter.ai/api/v1/chat/completions");
    assert.equal(init.headers.Authorization, `Bearer ${key}`);
    assert.equal(init.redirect, "error");
    assert(!init.body.includes(key));
    assert(JSON.parse(init.body).messages[0].content.includes("[REDACTED]"));
    return Response.json({ choices: [{ message: { content: "{}" } }] });
  });
  assert.deepEqual((await chatJson(request)).json, {});
});

test("provider errors display the status without reflecting credentials", async (t) => {
  t.mock.method(globalThis, "fetch", async () => Response.json({ error: { message: key } }, { status: 400 }));
  await assert.rejects(chatJson(request), (error) => error.message.includes("status 400") && !error.message.includes(key));
});
