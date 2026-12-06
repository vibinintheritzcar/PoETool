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

test("a free model's provider limit isn't reported as the player's own limit", async () => {
  const { rateLimitMessage } = await import("../apps/web/src/ai/openrouter.ts");
  const upstream = {
    error: { message: "Provider returned error", metadata: { raw: "google/gemma-4-31b-it:free is temporarily rate-limited upstream." } },
  };
  assert.match(rateLimitMessage(upstream, "google/gemma-4-31b-it:free", true), /busy for everyone.*isn't your limit/);
  assert.match(
    rateLimitMessage({ error: { message: "Rate limit exceeded: free-models-per-day" } }, "x:free", true),
    /today's free questions/,
  );
  assert.match(
    rateLimitMessage({ error: { message: "Rate limit exceeded: free-models-per-min" } }, "x:free", true),
    /20 free questions in a minute/,
  );
});

test("an empty reply from a thinking model is asked once more, with short thinking requested", async (t) => {
  const bodies = [];
  const replies = [
    { model: "a:free", choices: [{ message: { content: "" }, finish_reason: "length" }] },
    { model: "b:free", choices: [{ message: { content: '{"answer":"ok"}' }, finish_reason: "stop" }] },
  ];
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    bodies.push(JSON.parse(init.body));
    return new Response(JSON.stringify(replies[bodies.length - 1]), { status: 200 });
  });
  const result = await chatJson({ ...request, reasoning: true });
  assert.equal(bodies.length, 2);
  assert.deepEqual(bodies[0].reasoning, { effort: "low", exclude: true });
  assert.equal(bodies[0].max_tokens, 16000);
  assert.deepEqual(result, { json: { answer: "ok" }, model: "b:free" });
});

test("models that don't think aren't sent the reasoning parameter (it would rule them out)", async (t) => {
  let body;
  t.mock.method(globalThis, "fetch", async (_url, init) => {
    body = JSON.parse(init.body);
    return new Response(JSON.stringify({ choices: [{ message: { content: "{}" } }] }), { status: 200 });
  });
  await chatJson({ ...request, reasoning: false });
  assert.equal(body.reasoning, undefined);
});
